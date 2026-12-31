-- The log, the sub-addons, the commands, the minimap button and the guides.
-- CASE A disconnect in the instance leaves our log to the next login, wherever that is
local clock=1767441600
function time() return clock end
function IsResting() return false end
Zone,InstanceID="raid",2981
setup()
assert(Logging and F.ownLog and #LogWrites==1)
-- No countdown came before it.
fire("PLAYER_LOGOUT")
assert(Logging and #LogWrites==1 and F.account.log.at==clock and not F.account.log.away and F.account.log.scope=="raid")
-- A login without the addon's own log leaves nothing behind.
F.ownLog=nil;fire("PLAYER_LOGOUT")
assert(Logging and not F.account.log)

-- CASE After a disconnect our log is ours again: it goes on in the instance and ends after it
function time() return 1767441600 end
Zone,InstanceID,Logging,LogFormat="raid",2981,true,"1"
ForeverLensDB,ForeverLensAccount={},{log={at=1767441600-240,scope="raid"}}
fire("ADDON_LOADED","ForeverLens");fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",true,false);advance(7)
assert(F.ownLog and Logging and #LogWrites==0 and not F.account.log and F.logLabel()=="记录中")
Zone,InstanceID="none",0
fire("ZONE_CHANGED_NEW_AREA");advance(299)
assert(Logging and #LogWrites==0)
advance(2)
assert(not Logging and not F.ownLog and #LogWrites==1)

-- CASE After a disconnect a battleground ends our log at the door
function time() return 1767441600 end
Zone,InstanceID,Logging="pvp",489,true
ForeverLensDB,ForeverLensAccount={},{log={at=1767441600-60,scope="raid"}}
fire("ADDON_LOADED","ForeverLens");fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",true,false)
assert(not Logging and not F.ownLog and #LogWrites==1)

-- CASE Another character of the account ends the log that a disconnect left running
function time() return 1767441600 end
Zone,InstanceID,Logging="none",0,true
ForeverLensDB,ForeverLensAccount=nil,{seen=true,settings={auto=false},log={at=1767441600-60,scope="raid"}}
fire("ADDON_LOADED","ForeverLens");fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",true,false)
-- This one does not want a log at all, so nothing waits for a way back.
assert(not F.db.auto and not Logging and #LogWrites==1)

-- CASE A log is not taken over long after, without a time, or once somebody else has switched it
local clock=1767441600
function time() return clock end
Zone,InstanceID,Logging,LogFormat="raid",2981,true,"1"
for _,old in ipairs({{at=clock-3601},{at=clock+60},{},"broken"}) do
    F.setup({},{log=old})
    F.adoptLog(true,false)
    assert(not F.ownLog and not F.account.log)
end
ForeverLensDB,ForeverLensAccount={},{log={at=clock-60}}
fire("ADDON_LOADED","ForeverLens")
-- Another addon starts its log while the interface loads.
LoggingCombat(true)
fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",true,false);advance(7)
assert(not F.ownLog and Logging and #LogWrites==1 and F.logLabel()=="记录中 · 手动")
Zone,InstanceID="none",0
fire("ZONE_CHANGED_NEW_AREA");advance(400);fire("PLAYER_CAMPING");fire("PLAYER_LOGOUT")
assert(Logging and #LogWrites==1 and not F.account.log)

-- CASE A reload on the way back to the instance keeps our log for the rest of the five minutes
local clock=1767441600
function time() return clock end
function IsResting() return false end
Zone,InstanceID="raid",2981
setup()
Zone,InstanceID="none",0
fire("ZONE_CHANGED_NEW_AREA");advance(60)
fire("PLAYER_LOGOUT")
assert(Logging and #LogWrites==1 and F.account.log.away==60)
-- In a city a logout has no countdown either, so the log ends there as before.
function IsResting() return true end
fire("PLAYER_LOGOUT")
assert(not Logging and #LogWrites==2 and not F.account.log)

-- CASE The reloaded addon ends a log of ours when the five minutes are over, not later
function time() return 1767441600 end
Zone,InstanceID,Logging="none",0,true
ForeverLensDB,ForeverLensAccount={},{log={at=1767441600-10,away=60,scope="raid"}}
fire("ADDON_LOADED","ForeverLens");fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",false,true)
assert(F.ownLog and Logging and #LogWrites==0)
advance(229);assert(Logging)
advance(2);assert(not Logging and not F.ownLog and #LogWrites==1)

-- CASE Back in the instance after such a reload the same file runs on
function time() return 1767441600 end
Zone,InstanceID,Logging="none",0,true
ForeverLensDB,ForeverLensAccount={},{log={at=1767441600-10,away=60,scope="raid"}}
fire("ADDON_LOADED","ForeverLens");fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",false,true);advance(30)
-- The switch of that kind of instance still counts for it.
Zone,InstanceID="raid",2981
fire("ZONE_CHANGED_NEW_AREA");advance(600)
assert(Logging and F.ownLog and #LogWrites==0)
Zone,InstanceID="none",0
fire("ZONE_CHANGED_NEW_AREA");advance(20)
F.open("settings");click(F.ui.settings.switches.autoRaid)
assert(not Logging and #LogWrites==1)

-- CASE A stop that the client refuses is asked for again until it is done
Zone,InstanceID="raid",2981
setup()
local switch,refused,refuse=LoggingCombat,0,true
function LoggingCombat(...)
    if refuse and select("#",...)>0 then refused=refused+1;return nil end
    return switch(...)
end
local said=#Chats
Zone,InstanceID="none",0
fire("ZONE_CHANGED_NEW_AREA");advance(301)
-- What the log does is still known, and it is still ours.
assert(refused==1 and Logging and F.ownLog and F.logLabel()=="记录中")
advance(34)
assert(refused==4 and #Chats==said+1 and Chats[#Chats]:find("战斗日志没能停止，正在重试。",1,true))
advance(450)
assert(refused>=12 and refused<=15 and Logging and #Chats==said+1)
refuse=false;advance(46)
assert(not Logging and not F.ownLog and #LogWrites==2 and F.logLabel()=="等待进本")
local writes=#LogWrites;advance(300)
assert(#LogWrites==writes and #Chats==said+1)

-- CASE A start that the client refuses is asked for again as well, unless the player leaves first
local switch,refused,refuse=LoggingCombat,0,true
function LoggingCombat(...)
    if refuse and select("#",...)>0 then refused=refused+1;return nil end
    return switch(...)
end
Zone,InstanceID="raid",2981
setup()
assert(refused==1 and not Logging and not F.ownLog and F.logLabel()=="未在记录")
advance(30)
assert(refused==4 and Chats[#Chats]:find("战斗日志没能开启，正在重试。",1,true))
refuse=false;advance(46)
assert(Logging and F.ownLog and #LogWrites==1 and Chats[#Chats]:find("战斗日志已开启",1,true))
refuse=true;LoggingCombat(false);Logging=false
InstanceID=3052;fire("ZONE_CHANGED_NEW_AREA");advance(3)
local before=refused
Zone,InstanceID="none",0;fire("ZONE_CHANGED_NEW_AREA");advance(200)
assert(refused==before and not Logging)

-- CASE A stop that is refused at the logout is left to the next login
function time() return 1767441600 end
Zone,InstanceID="raid",2981
setup()
local switch=LoggingCombat
function LoggingCombat(...) if select("#",...)==0 then return switch() end end
fire("PLAYER_CAMPING");advance(20);fire("PLAYER_LOGOUT")
assert(Logging and F.ownLog and F.account.log.at==1767441600)

-- CASE A log that somebody else started says so, also when the switch did not come past the addon
Zone,InstanceID="none",0
setup();F.open("Overview")
LoggingCombat(true);advance(2)
assert(F.logLabel()=="记录中 · 手动" and F.ui.log.text=="记录中 · 手动" and not F.ownLog)
LoggingCombat(false);advance(2)
assert(F.ui.log.text=="等待进本")
-- Straight from the client: only its event tells.
Logging,LogFormat=true,"1";advance(100)
assert(F.ui.log.text=="等待进本")
fire("CHAT_LOGGING_CHANGED");advance(2)
assert(F.ui.log.text=="记录中 · 手动" and #LogWrites==2)
-- A missing position matters more than who started it.
LogFormat="0";advance(2);fire("CHAT_LOGGING_CHANGED");advance(2)
assert(F.ui.log.text=="记录中 · 无站位")
-- In a fight nothing is asked. The answer comes after it.
Combat=true;fire("PLAYER_REGEN_DISABLED")
Logging=false;fire("CHAT_LOGGING_CHANGED");advance(5)
assert(F.logging()==true)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(3)
assert(F.logging()==false and F.ui.log.text=="等待进本")

-- CASE The event of our own switch does not take the log away from us
local switch=LoggingCombat
function LoggingCombat(...)
    local on=switch(...)
    if select("#",...)>0 then fire("CHAT_LOGGING_CHANGED");C_Timer.After(0,function() fire("CHAT_LOGGING_CHANGED") end) end
    return on
end
Zone,InstanceID="raid",2981
setup();advance(100)
assert(Logging and F.ownLog and #LogWrites==1 and F.logLabel()=="记录中")
-- Stopped past the addon, it stays stopped until the next entry.
Logging=false;fire("CHAT_LOGGING_CHANGED");advance(2)
assert(F.suppressed and not F.ownLog and F.logLabel()=="已暂停记录" and #LogWrites==1)

-- CASE Asking for a log with both kinds of instances switched off leads to the choice
ForeverLensDB={autoRaid=false,autoParty=false}
Zone,InstanceID="raid",2981
setup()
SlashCmdList.FOREVERLENS("log on")
assert(F.db.auto and F.ui.root.shown and F.ui.view=="settings" and not Logging)
assert(Chats[#Chats]:find("团队副本和五人副本都没有勾选，请选择要记录的类型。",1,true))
click(F.ui.settings.switches.autoRaid)
assert(Logging and F.ownLog)

-- CASE The help lists every command once, with what it does, and leaves out pages that are switched off
setup()
local cmd=SlashCmdList.FOREVERLENS
local function lines(typed)
    local before=#Chats
    cmd(typed)
    local out={}
    for i=before+1,#Chats do out[#out+1]=(Chats[i]:gsub("|c%x%x%x%x%x%x%x%x",""):gsub("|r","")) end
    return out,table.concat(out,"\n").."\n"
end
local list,text=lines("help")
for _,line in ipairs({"/fl 或 /flens 打开和关闭窗口","/fl home  首页","/fl fights  首领战记录","/fl review  最近一场的概览","/fl enemies [import]  敌人明细", "/fl spirits  荒野之灵",
    "/fl mana me/team  我的回蓝、团队导入","/fl guide [首领]  首领攻略","/fl loot [首领或物品]  掉落图鉴","/fl bis  BiS 配装","/fl talents  推荐天赋",
    "/fl log on/off  副本自动记录","/fl logs  日志文件和桌面端","/fl status  版本和日志状态","/fl demo  示例战报","/fl settings  设置",
    "/fl icon on/off  小地图按钮","/fl theme  深色或浅色","/fl reset  窗口复位","/fl lab  实机验证页","/fl help  全部命令"}) do
    assert(text:find(line.."\n",1,true),line)
end
assert(#list==21 and not F.ui.root)
-- A pipe starts an escape in the client's chat.
for _,line in ipairs(list) do assert(not line:find("|",1,true),line) end
for _,name in ipairs({"帮助","幫助","?","HELP"}) do assert(#lines(name)==21) end
-- A word it does not know is named first.
local wrong=lines("hlep me|r")
assert(#wrong==22 and wrong[1]:find("没有命令 /fl hlep mer。",1,true))
assert(#lines("home now")==22 and #lines("log")==22 and #lines("icon maybe")==22 and #lines("mana all")==22)
F.db.guide,F.db.talents=false,false
DisabledAddOns.ForeverLens_BiS=true
list,text=lines("help")
assert(#list==18 and not text:find("/fl guide",1,true) and text:find("/fl loot",1,true) and not text:find("/fl bis",1,true) and not text:find("/fl talents",1,true))

-- CASE Every command answers to its Chinese names, with the spaces a player types
local m=manaSurface()
setup()
local u,cmd=F.ui,SlashCmdList.FOREVERLENS
local said=#Chats
-- Where the entry of the list in the rail leads.
local function fights()
    local menu,view=u.menu,u.view
    F.open("Overview");F.open("picker")
    return u.menu==menu and u.view==view and (menu or view~="report")
end
for typed,check in pairs({
    ["场次"]=fights, ["团本"]=fights,
    ["荒野之靈"]=function() return u.view=="spirits" and F.pages.spirits.frame.imported end,
    ["概览"]=function() return F.tab=="Overview" and u.view=="report" end, ["敌人明细"]=function() return F.tab=="EnemyDamageTaken" end,
    ["  攻略   3349 "]=function() return u.view=="guide" and u.book.boss.encounter==3349 end,
    ["掉落 巢母腰带"]=function() return u.view=="loot" and u.book.query~="" end,
    ["配装"]=function() return u.view=="best" and F.bestMode()=="best" end, ["gear"]=function() return u.view=="best" end,
    ["天赋"]=function() return u.view=="best" and F.bestMode()=="talents" end,
    ["桌面端"]=function() return u.menu=="desktop" end, ["设置"]=function() return u.view=="settings" end,
    ["回蓝 我的"]=function() return u.view=="mana" and F.personalMana.auto==true end,
    ["回蓝  团队"]=function() return u.view=="mana" and F.personalMana.auto==false end,
    ["mana   team"]=function() return u.view=="mana" and F.personalMana.auto==false end,
    ["重置"]=function() return u.root.shown and not F.db.x end,
}) do
    cmd(typed);assert(check(),typed)
end
assert(#Chats==said)
cmd("示例");assert(F.demo);cmd("示例");assert(not F.demo)
cmd("状态");assert(Chats[#Chats]:find("v"..F.version,1,true) and #Chats==said+1)
cmd("图标 off");assert(not F.db.button);cmd("图标 on");assert(F.db.button)
local light=F.db.light;cmd("主题");assert(F.db.light~=light)
-- A name that judges people is gone.
cmd("抓战犯");assert(Chats[said+4]:find("没有命令 /fl 抓战犯。",1,true))

-- CASE Somebody new is told how to open the addon, once and before anything else
Newcomer,Zone,InstanceID=true,"raid",2981
setup()
assert(#Chats==2 and Chats[1]:find("输入 /fl 或 /flens 打开。",1,true) and Chats[2]:find("战斗日志已开启",1,true))
fire("PLAYER_LOGOUT")
local account=ForeverLensAccount
F.setup(nil,account)
assert(F.account.settings and not F.account.seen)
fire("PLAYER_LOGIN");advance(6)
assert(#Chats==2)

-- CASE A /fl that another addon has as well is noticed, told once, and every hint names /flens
SlashCmdList.FASTLOOT=function() end
SLASH_FASTLOOT1,SLASH_FASTLOOT2="/fastloot","/FL"
Newcomer,Zone,InstanceID,Advanced=true,"raid",2981,"0"
setup()
assert(F.slash=="/flens" and F.account.slash)
assert(Chats[1]:find("输入 /flens 打开。",1,true) and Chats[2]:find("输入 /flens settings 打开高级战斗日志",1,true))
assert(#Chats==3 and Chats[3]:find("另一个插件也在用 /fl。本插件请用 /flens 打开。",1,true))
local before=#Chats
SlashCmdList.FOREVERLENS("help")
assert(Chats[before+1]:find("/flens 打开和关闭窗口",1,true) and Chats[before+2]:find("/flens home",1,true))
for i=before+1,#Chats do assert(not Chats[i]:find("/fl%f[%W]"),Chats[i]) end
-- The account remembers that it was told.
local again=F.setup({},ForeverLensAccount)
assert(F.account.slash)
before=#Chats
F.checkSlash(true)
assert(#Chats==before and F.slash=="/flens")
-- The other addon is gone.
SlashCmdList.FASTLOOT=nil
F.checkSlash(true)
assert(F.slash=="/fl" and #Chats==before and F.typed("用 /fl home 或 /flens")=="用 /fl home 或 /flens")

-- CASE A /fl that already went into the client's hash is found there
hash_SlashCmdList={["/FL"]=function() end}
setup()
assert(F.slash=="/flens")
hash_SlashCmdList["/FL"]=SlashCmdList.FOREVERLENS
F.checkSlash()
assert(F.slash=="/fl")
-- Whoever has switched the chat lines off is not told, and the hints are still right.
F.db.notify,F.account.slash=false,nil
hash_SlashCmdList["/FL"]=function() end
local before=#Chats
F.checkSlash(true)
assert(#Chats==before and F.slash=="/flens" and not F.account.slash)

-- CASE English help names the commands in English
setup()
local before=#Chats
SlashCmdList.FOREVERLENS("help")
local text=table.concat(Chats,"\n",before+1):gsub("|c%x%x%x%x%x%x%x%x",""):gsub("|r","")
for _,line in ipairs({"/fl or /flens opens and closes the window","/fl guide [boss]  Boss guides","/fl loot [boss or item]  Loot journal","/fl log on/off  Auto logging","/fl reset  Reset window"}) do
    assert(text:find(line,1,true),line)
end
assert(not text:find("[\228-\233]"))

-- CASE Boss fights from before a reload are read again and outlive the client's thirty segments
Pulled["Hydra"]=true
session(101,"Hydra",120,20);session(102,"小怪",30,10);session(103,"Hydra",95,20)
ForeverLensDB={fights={
    {id=101,name="Hydra",length=120,result="wipe",kind="raid",encounter=9001,pull=1},
    {id=103,name="Hydra",length=95,result="kill",kind="raid",encounter=9001,pull=2}}}
ForeverLensAccount={seen=true}
fire("ADDON_LOADED","ForeverLens");fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",false,true)
-- One fight a second, and nothing while the player fights.
advance(1);assert(not next(F.cache) or F.cache[103] and not F.cache[101])
Combat=true;fire("PLAYER_REGEN_DISABLED");advance(9)
assert(not F.cache[101])
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(8)
assert(F.cache[101] and F.cache[103] and not F.cache[102])
local calls=ApiCalls;advance(20);assert(ApiCalls==calls)
for i=104,140 do
    session(i,"小怪",20,5)
    if #Sessions>30 then local gone=table.remove(Sessions,1).sessionID;Data[gone],Details[gone]=nil,nil end
end
fire("DAMAGE_METER_COMBAT_SESSION_UPDATED",0,140);advance(1)
local kept={}
for i,item in ipairs(F.history) do if item.result then kept[#kept+1]=i end end
assert(#kept==2 and F.history[kept[1]].result=="kill" and F.history[kept[2]].result=="wipe")
F.select(kept[2],"DamageDone")
assert(F.current.stats and #F.current.stats.DamageDone.rows==20 and F.current.result=="wipe")

-- CASE A fight the client lists without numbers is not asked for over and over
Pulled["Hydra"]=true
session(101,"Hydra",120,20);session(102,"小怪",30,10)
Data[101]={}
ForeverLensDB={fights={{id=101,name="Hydra",length=120,result="wipe",kind="raid",encounter=9001}}}
fire("ADDON_LOADED","ForeverLens");fire("PLAYER_LOGIN");fire("PLAYER_ENTERING_WORLD",true,false);advance(8)
local calls=ApiCalls;advance(60)
assert(ApiCalls==calls and not F.cache[101])

-- CASE Others who fight on do not rebuild the page that is open
-- Keep the periodic logging status check separate from meter redraws.
ForeverLensDB={auto=false}
setup()
start("Hydra");advance(60);session(1,"Hydra",60,20);finish("Hydra",0);advance(4)
local draws,draw=0,F.draw
F.draw=function() draws=draws+1;return draw() end
F.open("DamageDone");advance(3)
session(2,"小怪",0,5)
local began=GetTime()
local function fight(seconds)
    for _=1,seconds*4 do
        advance(.25);Sessions[2].durationSeconds=GetTime()-began
        fire("DAMAGE_METER_CURRENT_SESSION_UPDATED")
    end
end
-- Numbers of the last fight that arrive late are still taken in, a few seconds later at most.
fight(2);draws=0
Data[1][0].combatSources[1].totalAmount=444000
fight(4)
assert(F.current.id==1 and F.current.stats.DamageDone.rows[1].amount==444000 and draws>=1 and draws<=2)
fight(14);draws=0
local calls=ApiCalls
fight(60)
assert(F.current.id==1 and draws==0 and ApiCalls-calls<=100)
-- An unrelated fight cannot add a row or redraw the fight list.
session(3,"野怪",0,5);fight(1)
assert(draws==0 and #F.history==1)
F.open("picker");draws=0
Sessions[3].durationSeconds=7;fire("DAMAGE_METER_CURRENT_SESSION_UPDATED");advance(1)
assert(draws==0)
fire("DAMAGE_METER_CURRENT_SESSION_UPDATED");advance(1)
assert(draws==0)

-- CASE A page that was drawn during a restriction shows the fight as soon as that is lifted
setup()
start("Hydra");advance(60);session(1,"Hydra",60,20);finish("Hydra",0);advance(12)
F.open("DamageDone")
Restriction=true;fire("ADDON_RESTRICTION_STATE_CHANGED");F.draw()
assert(F.ui.state.shown and not F.ui.report.reload.enabled)
Restriction=false;fire("ADDON_RESTRICTION_STATE_CHANGED");advance(.2)
assert(not F.ui.state.shown and F.ui.report.reload.enabled)

-- CASE An empty reset a few frames long is no pull, and neither is one of a few seconds that hurt nobody
local m=manaSurface()
setup()
for _,length in ipairs({.06,.12,.2,.25}) do
    start("Warden");advance(length);finish("Warden",0);advance(2)
    assert(#F.history==0 and #F.db.pulls==0 and #F.personalMana.fights==0 and not F.unlinked,length)
    assert(not (F.ui.glance and F.ui.glance.shown))
end
start("Warden");advance(.8);finish("Warden",0);advance(8)
assert(#F.history==0 and #F.db.pulls==1 and F.db.pulls[1].reset and not F.pulls.attempt(1) and #F.personalMana.fights==0)
start("Warden");advance(.8);session(1,"Warden",.8,3);finish("Warden",0);advance(8)
assert(#F.history==1 and not F.db.pulls[2].reset and F.pulls.attempt(2)==1 and #F.personalMana.fights==1)
-- Without mana the same holds.
m.max=0;m.class="WARRIOR"
Sessions={};fire("DAMAGE_METER_RESET");F.db.pulls={}
assert(#F.history==1 and F.history[1].id=="kept1")
start("Warden");advance(.2);finish("Warden",0);advance(8)
assert(#F.history==1 and #F.db.pulls==0)
start("Warden");advance(.2);finish("Warden",1);advance(8)
assert(#F.history==2 and #F.db.pulls==1 and F.history[1].result=="kill")

-- CASE After a kill the guide goes on to the next boss that still stands, and the loot page stays
local now=1767096000
function time() return now+math.floor(Clock) end
Zone,InstanceID="raid",2981
setup()
local u,cmd=F.ui,SlashCmdList.FOREVERLENS
local segment=0
local function pull(id,result)
    local name=F.encounters[id].name
    segment=segment+1
    start(name,id)
    advance(60);session(segment,name,60,20);fire("ENCOUNTER_END",id,name,242,20,result)
    Combat=false;fire("PLAYER_REGEN_ENABLED");advance(8)
end
local function opens(id,page) cmd("review");cmd(page or "guide");assert(u.book.boss.encounter==id,u.book.boss.encounter.." "..id) end
-- Nothing was pulled yet: the first boss of the raid the player stands in.
opens(3337)
pull(3337,0);opens(3337)
pull(3337,1);opens(3338);opens(3337,"loot")
-- By the entries of the window as well, coming from the report.
click(u.close);cmd("review");click(u.nav.guide);assert(u.book.boss.encounter==3338)
-- The two pages share their boss.
click(u.nav.loot);assert(u.book.boss.encounter==3338)
click(u.nav.report);click(u.nav.loot);assert(u.book.boss.encounter==3337)
-- The trash on the way is no boss.
segment=segment+1;Combat=true;fire("PLAYER_REGEN_DISABLED");advance(20);session(segment,"小怪",20,20)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(3)
assert(F.current.id==segment-1)
opens(3338);opens(3337,"loot")
-- Out of order: the last boss falls, then the list begins again with the ones that were left out.
pull(3349,1);opens(3338)
pull(3338,1);opens(3339)
-- The report of an earlier pull leads to its own boss.
cmd("review")
for i,item in ipairs(F.history) do if item.encounter==3337 and item.result=="wipe" then F.select(i) end end
click(u.nav.guide);assert(u.book.boss.encounter==3337)
-- In a fight its own boss, before anything else is known about it.
start(F.encounters[3341].name)
opens(3341)
fire("ENCOUNTER_END",3341,F.encounters[3341].name,242,20,0);Combat=false;fire("PLAYER_REGEN_ENABLED");advance(8)
-- When all are down it stays with the last one.
for _,boss in ipairs(F.zones["2981"].guide) do F.pulls.add({encounter=boss.encounter,result="kill"}) end
pull(3340,1);opens(3340)
-- Another instance starts at its own beginning. The next evening nothing is down.
InstanceID=1;Zone="none";fire("ZONE_CHANGED_NEW_AREA")
Zone,InstanceID="raid",249;fire("ZONE_CHANGED_NEW_AREA");advance(8)
opens(1084)
now=now+86400
local ahead,last,fell=F.standing(F.zones["2981"])
assert(ahead.encounter==3337 and not last and not next(fell))

-- CASE A boss that the player chose stays until the next pull has ended
function time() return 1767096000+math.floor(Clock) end
Zone,InstanceID="raid",2981
setup()
local u,cmd=F.ui,SlashCmdList.FOREVERLENS
local segment=0
local function pull(id,result)
    local name=F.encounters[id].name
    segment=segment+1
    start(name,id)
    advance(60);session(segment,name,60,20);fire("ENCOUNTER_END",id,name,242,20,result)
    Combat=false;fire("PLAYER_REGEN_ENABLED");advance(8)
end
pull(3341,1)
local function chosen(id)
    click(u.close);cmd("guide");assert(u.book.boss.encounter==id)
    click(u.nav.report);click(u.nav.guide);assert(u.book.boss.encounter==id)
    click(u.close);cmd("loot");assert(u.book.boss.encounter==id)
end
cmd("guide");assert(u.book.boss.encounter==3342)
-- By a click in the list, by name and by the choice of an instance.
click(u.journal.rows[8]);assert(u.book.boss.encounter==3344)
chosen(3344)
cmd("guide 3346");chosen(3346)
F.browse("guide",nil,F.zones["249"]);chosen(1084)
cmd("guide 3344")
-- Trash changes nothing, the next pull does, however it ends.
segment=segment+1;Combat=true;fire("PLAYER_REGEN_DISABLED");advance(20);session(segment,"小怪",20,20)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(3)
chosen(3344)
pull(3342,0);cmd("guide");assert(u.book.boss.encounter==3342)
-- Opening the report of another boss is a later choice.
cmd("guide 3344")
for i,item in ipairs(F.history) do if item.encounter==3341 then F.select(i) end end
cmd("guide");assert(u.book.boss.encounter==3341)
-- A search shows its match and is no choice.
cmd("review");click(u.nav.guide)
u.journal.search.search:SetText("奥妮克希亚");assert(u.book.boss.encounter==1084)
click(u.nav.report);click(u.nav.guide);assert(u.book.boss.encounter==3341)

-- CASE Bosses that fell tonight are ticked in the list, with the time
function time() return 1767096000 end
setup()
F.db.pulls={
    {n=1,encounter=3338,result="kill",when=1767000000,at="20:00"},
    {n=2,encounter=3337,result="kill",when=1767090000,at="20:10"},
    {n=3,encounter=3339,result="wipe",when=1767091000,at="20:30"},
    {n=4,encounter=3339,result="kill",when=1767092000,at="20:45"},
    {n=5,encounter=3340,result="wipe",when=1767093000,at="21:00"}}
F.openGuide("3341")
local rows=F.ui.journal.rows
local function ticked()
    local list={}
    for i,b in ipairs(rows) do if b.shown and b.fell.shown then list[#list+1]=i end end
    return table.concat(list," ")
end
assert(ticked()=="1 3" and rows[3].tip:find("今晚已击杀  20:45",1,true) and not (rows[2].tip or ""):find("今晚",1,true))
F.browse("loot");assert(ticked()=="1 3")
F.browse("guide",nil,F.zones["249"]);assert(ticked()=="")
F.db.pulls[6]={n=6,encounter=1084,result="kill",when=1767094000}
F.draw();assert(ticked()=="1")

-- CASE The line for the group says what the open page says, in whole sentences
setup()
local sent={}
function IsInRaid() return true end
function IsInGroup(n) return n==nil end
C_ChatInfo.SendChatMessage=function(text,channel) sent[#sent+1]={text,channel} end
SlashCmdList.FOREVERLENS("guide 3341")
local p,boss=F.ui.tactics,F.encounters[3341]
local names={"坦克","输出","治疗","全员","开打前"}
for i,label in ipairs(names) do
    assert(p.roles.items[i].caption.text==label)
    click(p.roles.items[i])
    assert(p.lines[i].body.shown and not p.lines[i%5+1].body.shown and p.clip.shown==false)
    local text=boss.guide[i] or i==4 and boss.brief or boss.prep
    assert(p.lines[i].body.text==text)
    local line="[月蚀女祭司] "..(i==4 and "" or label.." · ")..text
    assert(p.brief==line and p.send.tip:find(line,1,true) and #line<=245)
    click(p.copy);assert(p.clip.shown and p.clip.edit.selected==line)
    click(p.send);advance(4)
    assert(#sent==i and sent[i][1]==line and sent[i][2]=="RAID" and not p.clip.shown)
end
-- A line that is too long loses its last sentences, never the middle of one.
local long=boss.prep
boss.prep=string.rep("先标好位置。",20)
F.guidePane.render(p,setmetatable({encounter=1},{__index=boss}))
assert(#p.brief<=245 and #p.brief>220 and p.brief:sub(-#"先标好位置。")=="先标好位置。")
boss.prep=long
-- Without a page to choose, a dungeon boss has the three roles in one line.
SlashCmdList.FOREVERLENS("guide 3355")
assert(not p.roles.shown and p.brief:find("坦克 · ",1,true) and p.brief:find("输出 · ",1,true) and p.brief:find("治疗 · ",1,true))

-- CASE English guide pages carry the preparation and leave no number cut in two
setup()
SlashCmdList.FOREVERLENS("guide 3341")
local p,boss=F.ui.tactics,F.encounters[3341]
assert(#p.roles.items==5 and p.roles.items[4].caption.text=="Everyone" and p.roles.items[5].caption.text=="Setup")
click(p.roles.items[5])
assert(p.brief=="[Priestess of the Eclipse] Setup · "..boss.prep and boss.prep:find("^Mark separate spots"))
local made=setmetatable({name="Test",encounter=1,guide={"Stay 10.5 yards away. Move! Is it over? Yes.","b","c"}},{__index=boss})
click(p.roles.items[1])
F.guidePane.render(p,made)
assert(p.brief=="[Test] Tank · Stay 10.5 yards away. Move! Is it over? Yes.")

-- CASE English tier tokens of a boss can be told apart, with and without a chance beside them
setup()
F.openJournal("loot",F.encounters[3349])
local ui,K=F.ui,F.kit
local boss,rated=0,0
for id,list in pairs(F.loot) do
    local tokens={}
    for _,item in ipairs(list) do
        if F.lootSource[id] and F.lootSource[id][item]=="token" then tokens[item]=true end
    end
    if next(tokens) then
        F.openJournal("loot",F.encounters[id])
        local seen,count={},0
        for _,b in ipairs(ui.loot.rows) do
            if b.shown and tokens[b.itemID] then
                -- What a player can read: the name as far as its box goes, and the line below.
                local name=b.caption.text
                if K.measure(name,13)>b.caption.w then
                    name=name:sub(1,20)
                    assert(b.detail.text:find("^Tier token  ·  %a+$"),b.detail.text)
                end
                local read=name..b.detail.text
                assert(not seen[read],read)
                assert(K.measure(b.detail.text,11)<=b.detail.w)
                seen[read],count=true,count+1
                if b.rate.text~="" then rated=rated+1 end
            end
        end
        assert(count==3,id)
        boss=boss+1
    end
end
assert(boss==6 and rated>=12)

-- CASE The button on the map can be dragged along its edge and is there again after a login
Minimap:SetSize(140,140)
local cursor={0,0}
function GetCursorPosition() return cursor[1],cursor[2] end
setup()
local b=F.ui.mini
local function near(x,y) return math.abs(b.x-x)<.01 and math.abs(-b.y-y)<.01 end
-- Top left until the player moves it.
assert(b.at=="CENTER" and near(-75*math.sqrt(.5),75*math.sqrt(.5)))
b.scripts.OnEnter(b);assert(GameTooltip.shown)
b.scripts.OnDragStart(b)
assert(not GameTooltip.shown)
-- The middle of the map is at 70,70. The button follows the direction, not the distance.
cursor={400,70};b.scripts.OnUpdate(b)
assert(near(75,0) and math.abs(F.db.minimap.minimapPos)<.01)
cursor={70,20};b.scripts.OnUpdate(b)
assert(near(0,-75) and math.abs(F.db.minimap.minimapPos-270)<.01)
b.scripts.OnDragStop(b)
assert(not b.scripts.OnUpdate)
fire("PLAYER_ENTERING_WORLD",false,false)
assert(near(0,-75))
-- A map that another addon made larger and square later on.
Minimap:SetSize(200,200)
function GetMinimapShape() return "SQUARE" end
F.db.minimap.minimapPos=45;F.minimap()
assert(near(105,105))
F.db.minimap.minimapPos=0;F.minimap()
assert(near(105,0))
-- A drawer decides itself where its buttons are.
b.parent=CreateFrame("Frame",nil,UIParent)
b.scripts.OnDragStart(b)
assert(not b.scripts.OnUpdate)
F.minimap();assert(near(105,0))

-- CASE The place on the map is kept for a library that comes later
ForeverLensDB={minimap={minimapPos=200}}
Minimap:SetSize(140,140)
setup()
local native=F.ui.mini
assert(math.abs(native.x-75*math.cos(math.rad(200)))<.01)
local kept
local ldb,icons={NewDataObject=function(_,_,data) return data end},{Show=function() end,Hide=function() end}
function icons:Register(name,_,options) kept=options;self.button=CreateFrame("Button","LibDBIcon10_"..name,Minimap) end
function icons:GetMinimapButton() return self.button end
LibStub={GetLibrary=function(_,name) return name=="LibDBIcon-1.0" and icons or ldb end}
fire("ADDON_LOADED","OtherAddon")
assert(F.ui.mini==icons.button and not native.shown and kept==F.db.minimap and kept.minimapPos==200)

-- CASE Both mouse buttons do the same on the map and in the client's list of addons
setup()
local u=F.ui
for _,press in ipairs({function(mouse) click(u.mini,mouse) end,function(mouse) ForeverLens_CompartmentClick("ForeverLens",mouse) end}) do
    press("LeftButton");assert(u.root.shown and u.view=="home" and not u.menu)
    press("LeftButton");assert(not u.root.shown)
    press("RightButton");assert(u.root.shown and u.view=="settings")
    press("LeftButton");assert(not u.root.shown)
end
u.mini.scripts.OnEnter(u.mini)
assert(GameTooltip.text:find("等待进本",1,true))
-- An opening asks once whether the log still runs. Nobody told the addon of this switch.
Logging,LogFormat=true,"1";advance(5)
click(u.mini);assert(u.log.text=="记录中 · 手动")

-- CASE The first opening of the window loads what can be opened there, a moment later and one folder at a time
local load,loads=C_AddOns.LoadAddOn,{}
C_AddOns.LoadAddOn=function(name) assert(not Combat);loads[#loads+1]=name;return load(name) end
setup();advance(60)
assert(#loads==0,"a player who never opens the window needs none of them")
F.open()
assert(#loads==0)
advance(1.1);assert(#loads==1)
advance(1.1);assert(#loads==2 and loads[1]~=loads[2])
advance(60);assert(#loads==2)
local said=#Chats
Combat=true;fire("PLAYER_REGEN_DISABLED")
SlashCmdList.FOREVERLENS("guide 3341")
assert(F.ui.view=="guide" and F.ui.book.boss.encounter==3341)
SlashCmdList.FOREVERLENS("talents")
assert(F.ui.view=="best" and #loads==2 and #Chats==said)

-- CASE Entering an instance loads the guides, and nothing the player has hidden or never asks for there
ForeverLensDB={best=true}
local load,loads=C_AddOns.LoadAddOn,{}
C_AddOns.LoadAddOn=function(name) loads[#loads+1]=name;return load(name) end
setup();assert(#loads==0)
Zone,InstanceID="raid",2981
fire("ZONE_CHANGED_NEW_AREA");advance(3)
assert(#loads==1 and loads[1]=="ForeverLens_Journal" and F.journalImpl)
Zone,InstanceID="party",33
fire("ZONE_CHANGED_NEW_AREA");advance(3)
assert(#loads==1 and not F.ui.root)

-- CASE Hidden pages are not loaded ahead
ForeverLensDB={guide=false,loot=false,best=false,talents=true}
Zone,InstanceID="raid",2981
setup();F.open();advance(5)
assert(not F.journalImpl and F.bisImpl)

-- CASE A load that a fight refuses says when it works, and is done once the fight is over
local load,asked=C_AddOns.LoadAddOn,0
C_AddOns.LoadAddOn=function(name)
    asked=asked+1
    if Combat then return false,"IN_COMBAT" end
    return load(name)
end
setup()
F.open("Overview")
Combat=true;fire("PLAYER_REGEN_DISABLED");advance(3)
assert(asked==0,"nothing is loaded ahead in a fight")
SlashCmdList.FOREVERLENS("guide 3341")
assert(asked==1 and F.ui.view=="report")
assert(Chats[#Chats]:find("战斗中不能加载「无限战纪 - 首领攻略与掉落图鉴」，脱战后再打开。",1,true))
local said=#Chats
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(7)
-- The report of the fight stays on the screen.
assert(F.journalImpl and F.bisImpl and F.ui.view=="report" and #Chats==said)
SlashCmdList.FOREVERLENS("guide 3341")
assert(F.ui.view=="guide" and #Chats==said)

-- CASE A client that loads in combat opens the page at once and without a word
setup()
Combat=true;fire("PLAYER_REGEN_DISABLED")
local said,calls=#Chats,ApiCalls
SlashCmdList.FOREVERLENS("guide 3341")
assert(F.ui.view=="guide" and F.ui.book.boss.encounter==3341 and F.ui.root.shown)
SlashCmdList.FOREVERLENS("talents")
assert(F.ui.view=="best" and F.bestMode()=="talents")
assert(#Chats==said and ApiCalls==calls)

-- CASE A folder that is not there and one that is not ticked are told apart
C_AddOns.DoesAddOnExist=function(name) return name~="ForeverLens_Journal" end
AddOnTitles.ForeverLens_Journal=nil
DisabledAddOns.ForeverLens_BiS=true
setup();F.open("report")
assert(F.moduleState("guide")=="missing" and F.moduleState("loot")=="missing" and F.moduleState("best")=="disabled")
assert(F.moduleInstalled("guide")==false and F.moduleInstalled("talents")==false)
assert(not F.ui.nav.guide.shown and not F.ui.nav.talents.shown)
SlashCmdList.FOREVERLENS("guide")
assert(Chats[#Chats]:find("没有安装「首领攻略与掉落图鉴」（ForeverLens_Journal）。请把压缩包里的三个文件夹都放进 AddOns，再重启游戏。",1,true))
SlashCmdList.FOREVERLENS("talents")
-- The name is the one the player reads in the AddOns list. The folder means nothing there.
assert(Chats[#Chats]:find("「无限战纪 - BiS 配装与推荐天赋」未启用。请在插件列表中勾选，再重载界面。",1,true))
assert(not Chats[#Chats]:find("ForeverLens_BiS",1,true) and not Chats[#Chats]:find("|cfff4c47a无限战纪|r - ",1,true))
assert(F.ui.view=="report")

-- CASE English clients name a sub-addon as their AddOns list does
DisabledAddOns.ForeverLens_Journal=true
setup()
assert(F.moduleTitle("loot")=="ForeverLens - Guides & Loot")
SlashCmdList.FOREVERLENS("loot")
assert(Chats[#Chats]:find("ForeverLens - Guides & Loot is not enabled. Tick it in the AddOns list, then reload the UI.",1,true))
AddOnTitles.ForeverLens_Journal=nil
assert(F.moduleTitle("loot")=="Guides & Loot")

-- CASE A client that does not tell the state of a sub-addon keeps its entries, and a click finds out
C_AddOns={LoadAddOn=C_AddOns.LoadAddOn,GetAddOnEnableState=function(name,who) assert(who==nil,"bad argument #2");return 2 end}
IsAddOnLoaded,GetAddOnEnableState,LoadAddOn=nil,nil,nil
UnitName=function() return "Caster" end
setup();F.open("report")
assert(F.moduleState("guide")==nil and F.moduleInstalled("best")==nil)
local nav=F.ui.nav
assert(nav.guide.shown and nav.loot.shown and nav.best.shown and nav.talents.shown and F.sections.Start.frame.guide.shown)
click(nav.guide);assert(F.ui.view=="guide")
click(nav.talents);assert(F.ui.view=="best" and F.moduleState("best")=="ready")

-- CASE The AddOns list answers through GetAddOnInfo as well
UnitName=function() return "Caster" end
C_AddOns.DoesAddOnExist,C_AddOns.GetAddOnEnableState,GetAddOnEnableState=nil,nil,nil
local loadable,reason
C_AddOns.GetAddOnInfo=function(name) return name,name,"",loadable,reason end
setup()
for _,row in ipairs({{false,"DEMAND_LOADED","ready"},{true,nil,"ready"},{false,"DISABLED","disabled"},{false,"MISSING","missing"},{false,"CORRUPT",nil}}) do
    loadable,reason=row[1],row[2]
    assert(F.moduleState("loot")==row[3],tostring(reason))
end
ADDON_CORRUPT="Corrupt"
C_AddOns.LoadAddOn=function() return false,"CORRUPT" end
SlashCmdList.FOREVERLENS("loot")
assert(Chats[#Chats]:find("无法加载「无限战纪 - 首领攻略与掉落图鉴」。 Corrupt",1,true))

-- CASE A load that returns nothing is judged by what the files left behind
local load=C_AddOns.LoadAddOn
C_AddOns.LoadAddOn=function(name) load(name) end
setup()
local said=#Chats
SlashCmdList.FOREVERLENS("guide 3341")
assert(F.ui.view=="guide" and #Chats==said)

-- CASE A folder with files missing says so in one sentence and leaves the report alone: guides and gear lists
MissingFiles={["Guides.lua"]=true,["BestData.lua"]=true}
setup();F.open("report")
for command,line in pairs({guide="「无限战纪 - 首领攻略与掉落图鉴」（ForeverLens_Journal）缺少文件。请重新安装三个文件夹，再重启游戏。",
    bis="「无限战纪 - BiS 配装与推荐天赋」（ForeverLens_BiS）缺少文件。请重新安装三个文件夹，再重启游戏。"}) do
    local said=#Chats
    SlashCmdList.FOREVERLENS(command)
    assert(#Chats==said+1 and Chats[#Chats]:find(line,1,true))
    assert(F.ui.view=="report" and F.sections.Start.frame.shown)
end
assert(F.moduleState("loot")=="incomplete" and F.moduleState("talents")=="incomplete" and F.itemSummary(19364)=="")
-- The entries stay, so that a click can tell why.
assert(F.ui.nav.guide.shown and F.ui.nav.best.shown)

-- CASE A folder with files missing says so in one sentence and leaves the report alone: loot and talents
MissingFiles={["Loot.lua"]=true,["TalentData.lua"]=true}
setup();F.open("report")
for _,command in ipairs({"guide 3341","loot","talents"}) do
    SlashCmdList.FOREVERLENS(command)
    assert(Chats[#Chats]:find("缺少文件",1,true) and F.ui.view=="report")
end
start("Eclipse");advance(30);session(41,"Eclipse",30,20);finish("Eclipse",1);advance(2)
click(F.ui.report.tabs.Deaths)
assert(F.tab=="Deaths" and F.moduleState("guide")=="incomplete")

-- CASE A folder with files missing says so in one sentence and leaves the report alone: the pages themselves
MissingFiles={["Journal.lua"]=true,["Best.lua"]=true}
setup();F.open("report")
for _,command in ipairs({"guide","bis"}) do
    SlashCmdList.FOREVERLENS(command)
    assert(Chats[#Chats]:find("缺少文件",1,true) and F.ui.view=="report")
end

-- CASE A sub-addon of another version is not opened, and both versions are named
setup();F.open("report")
local installedSubVersion = F.version
F.version=installedSubVersion..".1"
for command,title in pairs({guide="无限战纪 - 首领攻略与掉落图鉴",talents="无限战纪 - BiS 配装与推荐天赋"}) do
    SlashCmdList.FOREVERLENS(command)
    assert(Chats[#Chats]:find("「"..title.."」是 "..installedSubVersion.." 版，主插件是 "..F.version.." 版。请把三个文件夹一起更新，再重启游戏。",1,true))
    assert(F.ui.view=="report")
end
assert(F.moduleState("loot")=="outdated" and F.moduleInstalled("loot") and F.ui.nav.loot.shown)

-- CASE The test page lists the questions of every module in order, and a broken one stays alone
F.lab.rows={}
F.lab.add(220,"second",function() return "two","green" end)
F.lab.add(110,"first",function() return "one | red" end)
F.lab.add(221,"third",function() error("no such call") end)
F.lab.add(330,"fourth",function() end)
F.lab.add(220,"after second",function() return 7 end)
F.lab.add(340,"secret",function() return SECRET end)
setup();F.open("lab")
local v=F.ui.lab.live
local seen={}
for i,row in ipairs(v.rows) do seen[i]=row.name.text.."="..row.value.text..(row.rule.shown and " -" or "") end
assert(table.concat(seen,", ")=="first=one  red, second=two -, after second=7, third=no such call, fourth=— -, secret=—",table.concat(seen,", "))
-- Drawing it again makes nothing new.
local made=#UIObjects
F.draw();F.draw()
assert(#UIObjects==made and v:IsVisible() and not F.ui.lab.bench:IsVisible())
