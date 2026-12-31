-- CASE A complete empty roster followed by a single entry stays with the player when chosen so
local m=formRaid("private")
assert(F.db.arrival=="private")
local before=#Chats
m.update(2,"海加尔峰")
advance(3)
assert(#Chats==before+1 and Chats[#Chats]:find("Else-Realm 首位进入 海加尔峰",1,true))
m.update(1,"海加尔峰")
m.update(2,"Road")
m.update(1,"Road")
m.locations[3]="Road"
m.update(4,"海加尔峰")
advance(12)
assert(#Chats==before+1 and #m.posts==0)
m.update(1,"深穴")
advance(3)
assert(#Chats==before+2 and Chats[#Chats]:find("First 首位进入 深穴",1,true))
fire("GROUP_LEFT")
m.update(1,"Road")
m.update(2,"深穴")
advance(3)
assert(#Chats==before+3 and Chats[#Chats]:find("Else-Realm",1,true))

-- CASE The own entry is known from the own place before the roster has it
local m=formRaid("private")
Zone,InstanceID="raid",2981
fire("PLAYER_ENTERING_WORLD")
advance(2)
assert(m.told("Third 首位进入 海加尔峰")==1 and #m.posts==0)
m.update(3,"海加尔峰")
fire("PLAYER_ENTERING_WORLD",false,true)
advance(3)
assert(#m.posts==0 and m.told("首位进入")==1)

-- CASE An offline member, one without a zone and an empty own row keep nobody quiet in 10, 20 and 40
local m=formRaid("raid",nil,10)
local function evening(size,raid)
    -- Everybody goes home, and another group is formed.
    m.active=false;fire("GROUP_LEFT",1);advance(1)
    for i=4,40 do m.names[i],m.locations[i]=i<=size and "Guest"..i or nil,"City" end
    m.active,m.posts=true,{}
    m.locations[1],m.locations[2],m.locations[3]="City","City",nil
    m.offline={[1]=true,[size]=true}
    m.locations[5]=nil
    m.locations[7]="Unknown"
    fire("GROUP_JOINED",1);fire("GROUP_ROSTER_UPDATE");m.wait(30)
    assert(#m.posts==0)
    m.locations[6]=raid;advance(6)
    assert(#m.posts==1 and m.posts[1]=="[ForeverLens] Guest6 首位进入 "..raid,size)
    -- The rest of the raid follows, the late ones come online, and nothing more is said.
    for i=1,size do m.locations[i],m.offline[i]=raid,nil;advance(1) end
    m.wait(60)
    assert(#m.posts==1)
end
evening(10,"深穴")
evening(20,"海加尔峰")
evening(40,"奥妮克希亚的巢穴")

-- CASE No way to say offline makes a member readable or silences the others
local m=formRaid("raid",nil,20)
local roster=GetRaidRosterInfo
local forms={{nil,"离线"},{false,"Offline"},{0,""},{nil,nil},{SECRET,SECRET},{1,"未知"},{true,"???"},{1,"Desconectado"}}
PLAYER_OFFLINE="Desconectado"
GetRaidRosterInfo=function(i)
    local f=forms[i-10]
    if f then return m.names[i],0,1,0,"Mage","MAGE",f[2],f[1],nil end
    return roster(i)
end
advance(4)
m.locations[2]="海加尔峰"
advance(6)
assert(#m.posts==1 and m.posts[1]:find("Else-Realm 首位进入",1,true))

-- CASE The player goes in first through a long loading screen and says it at once
local m=formRaid("raid",nil,20)
for i=4,20 do m.near[i]=true end
advance(1)
m.enter(2981,"海加尔峰",25)
advance(2.5)
assert(#m.posts==1 and m.posts[1]=="[ForeverLens] Third 首位进入 海加尔峰" and #m.names[3]>0)
for i=4,20 do m.locations[i]="海加尔峰";advance(.5) end
m.wait(30)
assert(#m.posts==1)

-- CASE The client takes two seconds to know the own place after the loading screen
local m=formRaid("raid",nil,20)
local settled=true
IsInInstance=function() return settled and Zone=="raid",settled and Zone or "none" end
settled=false
m.enter(2981,"海加尔峰",5)
advance(2)
assert(F.zone()==nil and #m.posts==0)
settled=true
advance(3)
assert(#m.posts==1 and m.posts[1]=="[ForeverLens] Third 首位进入 海加尔峰")
m.locations[1]="海加尔峰";advance(10)
assert(#m.posts==1)

-- CASE The first one inside is named and not the first one at the door
local m=formRaid("raid",nil,20)
m.near[1],m.near[2]=true,true
advance(2)
m.near[1]=nil;advance(2)
-- The second one has the faster computer.
m.near[2]=nil;advance(2);m.locations[2]="海加尔峰"
advance(3);m.locations[1]="海加尔峰";advance(4)
assert(#m.posts==1 and m.posts[1]=="[ForeverLens] Else-Realm 首位进入 海加尔峰")

-- CASE Whoever is there when the own loading screen ends was faster
local m=formRaid("raid",nil,20)
m.near[1]=true
advance(2)
fire("PLAYER_LEAVING_WORLD");advance(6)
-- Drawn at once. The roster still has both of them outside.
Zone,InstanceID="raid",2981
fire("PLAYER_ENTERING_WORLD",false,false)
advance(8)
assert(#m.posts==1 and m.posts[1]=="[ForeverLens] First 首位进入 海加尔峰")
-- Seen after a gap, so a client that watched all the time goes before this one.
assert(#m.mail==2 and m.mail[2]:match("^A1 2981 0 %d+$"))

-- CASE Two or three who came in while this client could not look are named together
local m=formRaid("raid",nil,20)
local function word(text) fire("CHAT_MSG_ADDON","ForeverLens",text,"RAID","Guest9") end
-- A summon to the door takes 25 seconds. Two are inside when the screen is gone. Which of them was faster nobody
-- knows here, so this client speaks last: its number has a digit more.
fire("PLAYER_LEAVING_WORLD");advance(5)
m.locations[8]="海加尔峰";advance(16);m.locations[2]="海加尔峰";advance(4)
fire("PLAYER_ENTERING_WORLD",false,false);advance(1)
assert(m.mail[#m.mail]:match("^A1 2981 0 1%d%d%d%d%d%d$"),m.mail[#m.mail])
word("A1 2981 0 999999");advance(2.5);assert(#m.posts==0)
advance(1.5)
assert(#m.posts==1 and m.posts[1]=="[ForeverLens] Else-Realm、Guest8 最先进入 海加尔峰",m.posts[1])
-- One is inside and the next comes half a second later. The first is certain.
fire("PLAYER_LEAVING_WORLD");advance(5);m.locations[5]="深穴";advance(10)
fire("PLAYER_ENTERING_WORLD",false,false);advance(.5)
m.locations[6]="深穴";m.wait(20)
assert(#m.posts==2 and m.posts[2]=="[ForeverLens] Guest5 首位进入 深穴")
-- A boss fight elsewhere hides them just the same.
Zone,InstanceID="party",329
fire("ENCOUNTER_START",484,"Boss",1,5);advance(6)
m.locations[9]="奥妮克希亚的巢穴";advance(20);m.locations[10]="奥妮克希亚的巢穴";advance(10)
fire("ENCOUNTER_END",484,"Boss",1,5,1);m.wait(20)
assert(#m.posts==3 and m.posts[3]=="[ForeverLens] Guest9、Guest10 最先进入 奥妮克希亚的巢穴")

-- CASE Who went in behind the back of somebody at the door is named as well
local m=formRaid("raid",nil,20)
GetRealZoneText=function() return "奥妮克希亚的巢穴" end
advance(2)
m.locations[4]="奥妮克希亚的巢穴";m.wait(40);m.locations[7]="奥妮克希亚的巢穴";advance(5)
GetRealZoneText=function() return "尘泥沼泽" end
m.wait(20)
assert(#m.posts==1 and m.posts[1]=="[ForeverLens] Guest4、Guest7 最先进入 奥妮克希亚的巢穴")

-- CASE Where more than three were in before this client could look only the player is told
local m=formRaid("raid",nil,20)
local told=function() return m.told("没看到谁是第一个") end
fire("PLAYER_LEAVING_WORLD");advance(5)
for i=4,8 do m.locations[i]="海加尔峰" end;advance(10)
fire("PLAYER_ENTERING_WORLD",false,false);advance(5)
assert(#m.posts==0 and told()==0 and F.arrival.last.why=="inside" and F.arrival.last.number==5)
m.wait(20)
assert(#m.posts==0 and told()==1 and Chats[#Chats]:find("海加尔峰 · 已有 5 人进本",1,true))
-- Somebody who saw it says so in time.
fire("PLAYER_LEAVING_WORLD");advance(5)
for i=9,12 do m.locations[i]="深穴" end;advance(10)
fire("PLAYER_ENTERING_WORLD",false,false);advance(4)
fire("CHAT_MSG_RAID","[ForeverLens] Guest9 首位进入 深穴","Guest9");m.wait(20)
assert(#m.posts==0 and told()==1)
-- A group that is left has nothing more to say.
fire("PLAYER_LEAVING_WORLD");advance(5)
for i=13,16 do m.locations[i]="奥妮克希亚的巢穴" end;advance(10)
fire("PLAYER_ENTERING_WORLD",false,false);advance(4)
fire("GROUP_LEFT",1);m.wait(20)
assert(told()==1)

-- CASE Two or three who come in together are named and four are not
local m=formRaid("raid",nil,20)
m.locations[4],m.locations[2]="海加尔峰","海加尔峰"
advance(6)
assert(#m.posts==1 and m.posts[1]=="[ForeverLens] Else-Realm、Guest4 最先进入 海加尔峰",m.posts[1])
m.locations[5],m.locations[6],m.locations[7]="深穴","深穴","深穴"
advance(6)
assert(#m.posts==2 and m.posts[2]=="[ForeverLens] Guest5、Guest6、Guest7 最先进入 深穴")
for i=8,11 do m.locations[i]="奥妮克希亚的巢穴" end
m.wait(30)
assert(#m.posts==2 and F.arrival.last.why=="many" and F.arrival.last.number==4)
assert(m.told("奥妮克希亚的巢穴 · 已有 4 人进本，没看到谁是第一个")==1)

-- CASE Whoever is inside at the first look keeps that raid quiet and only that one
local m=formRaid("raid","海加尔峰")
local n=#Chats
m.update(2,"City")
m.update(3,"海加尔峰")
m.update(1,"海加尔峰")
advance(5)
assert(#m.posts==0 and #Chats==n and F.arrival.last.why=="inside" and F.arrival.last.number==1)
m.locations[1]="深穴"
m.update(2,"深穴")
advance(6)
-- Two together are named since 1.7.0.
assert(#m.posts==1 and m.posts[1]=="[ForeverLens] First、Else-Realm 最先进入 深穴")
m.update(2,"City")
m.update(1,"City")
m.update(1,"深穴")
m.update(2,SECRET)
m.update(2,"奥妮克希亚的巢穴")
advance(5)
-- A place that could not be read for a moment is no reason to be silent.
assert(#m.posts==2 and m.posts[2]:find("Else-Realm 首位进入 奥妮克希亚的巢穴",1,true) and Violations==0)

-- CASE A member who was already inside upon joining is not reported
local m=formRaid("raid")
m.names[4]="Late"
m.update(4,"深穴")
m.update(1,"深穴")
m.names[2]=SECRET
m.update(2,"海加尔峰")
advance(6)
m.names[2]="|cffffffPlayer"
advance(6)
assert(#m.posts==0 and Violations==0 and F.arrival.last.why=="inside")
m.names[2],m.locations[2]="Else-Realm","City"
m.update(1,"奥妮克希亚的巢穴")
advance(6)
assert(#m.posts==1 and m.posts[1]:find("First 首位进入 奥妮克希亚的巢穴",1,true))

-- CASE Joining a raid that is inside, a reload inside and an addon that starts late stay quiet
local m=formRaid("raid",nil,20)
m.active=false;fire("GROUP_LEFT",1);m.wait(60)
for i=4,18 do m.locations[i]="海加尔峰" end
m.active=true
fire("GROUP_JOINED",1,"Party-0-1");fire("GROUP_ROSTER_UPDATE");m.wait(20)
m.enter(2981,"海加尔峰",5);m.wait(20)
assert(#m.posts==0 and m.told("首位进入")==0 and F.arrival.last.why=="inside" and F.arrival.last.number==15)
-- A battleground in between is another group.
fire("GROUP_JOINED",2);fire("GROUP_LEFT",2);advance(3)
m.locations[1]="海加尔峰";advance(10)
assert(#m.posts==0)

-- CASE A party that becomes a raid at the door is watched from there
local m=formRaid("raid",nil,20)
m.active=false;fire("GROUP_LEFT",1);advance(1)
local names=m.names
m.names={names[1],names[2],names[3]};m.locations={"City","City","City"}
fire("GROUP_JOINED",1);fire("GROUP_ROSTER_UPDATE");m.wait(120)
m.active=true
fire("GROUP_ROSTER_UPDATE");advance(1)
-- The leader goes in while the others are still on their way.
m.locations[1]="海加尔峰";advance(5)
assert(#m.posts==1 and m.posts[1]:find("First 首位进入 海加尔峰",1,true))
for i=4,20 do m.names[i],m.locations[i]="Guest"..i,"City";fire("GROUP_ROSTER_UPDATE");advance(1) end
for i=4,20 do m.locations[i]="海加尔峰";advance(1) end
m.wait(30)
assert(#m.posts==1)
-- A party for a while and a raid again. Who is inside then may have been there for long.
m.active=false;fire("GROUP_ROSTER_UPDATE");advance(5)
m.locations[1],m.locations[2]="深穴","深穴"
m.active=true;fire("GROUP_ROSTER_UPDATE");advance(6)
assert(#m.posts==1 and F.arrival.last.why=="inside" and F.arrival.last.number==2)

-- CASE One line per raid until it stood empty for half an hour or the group was formed anew
local m=formRaid("raid",nil,20)
local function all(zone) for i=1,20 do if i~=3 then m.locations[i]=zone end end end
m.locations[2]="海加尔峰";advance(6);all("海加尔峰");m.wait(600)
assert(#m.posts==1)
-- A wipe. Everybody is a ghost outside for minutes and runs back.
all("City");for i=1,20 do m.dead[i]=true end
m.wait(240);m.locations[5]="海加尔峰";advance(6);all("海加尔峰");m.dead={};m.wait(60)
assert(#m.posts==1)
-- The second raid of the evening.
all("City");m.wait(300)
m.locations[7]="深穴";advance(6);all("深穴");m.wait(300)
assert(#m.posts==2 and m.posts[2]:find("Guest7 首位进入 深穴",1,true))
-- The same people the next evening, still in one group.
all("City");m.wait(1900)
m.locations[8]="海加尔峰";advance(6)
assert(#m.posts==3 and m.posts[3]:find("Guest8 首位进入 海加尔峰",1,true))
-- Formed anew.
all("City");m.wait(20);fire("GROUP_LEFT",1);fire("GROUP_JOINED",1);advance(10)
m.locations[9]="海加尔峰";advance(6)
assert(#m.posts==4 and m.posts[4]:find("Guest9 首位进入 海加尔峰",1,true))

-- CASE Ghosts that run back tell that the raid was open before
local m=formRaid("raid",nil,20)
for i=4,9 do m.dead[i]=true end
advance(4)
m.dead[5]=nil;m.locations[5]="海加尔峰"
advance(6)
assert(#m.posts==0 and F.arrival.last.why=="corpse")

-- CASE A reload in the middle of the evening does not begin it anew
WallClock="20:00"
local m=formRaid("raid",nil,20)
F.db.pulls={{n=1,encounter=3349,result="wipe",map=2981,when=time()-1200}}
fire("GROUP_LEFT",1);advance(1)
-- What a reload leaves behind: a new client, the old records, the old group.
F.arrival.joined=nil
fire("GROUP_ROSTER_UPDATE");advance(3)
m.locations[2]="海加尔峰";advance(6)
assert(#m.posts==0 and F.arrival.last.why=="tonight")
m.locations[1]="深穴";advance(6)
assert(#m.posts==1)
-- Yesterday's fights do not count.
F.db.pulls[1].when=time()-90000
fire("GROUP_LEFT",1);m.locations[2],m.locations[1]="City","City";advance(1)
F.arrival.joined=nil
fire("GROUP_ROSTER_UPDATE");advance(3)
m.locations[2]="海加尔峰";advance(6)
assert(#m.posts==2)

-- CASE A fight or locked chat holds the line back for a minute and not longer
local m=formRaid("raid",nil,20)
Combat=true;fire("PLAYER_REGEN_DISABLED")
m.locations[2]="海加尔峰";advance(5);m.locations[1]="海加尔峰";m.wait(20)
assert(#m.posts==0)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(3)
assert(#m.posts==1 and m.posts[1]:find("Else-Realm 首位进入",1,true))
Held[5]=true
m.locations[1]="深穴";m.wait(30)
assert(#m.posts==1 and #Chats>0 and m.told("深穴")==0)
Held[5]=nil;advance(3)
assert(#m.posts==2 and m.posts[2]:find("First 首位进入 深穴",1,true))
Held[5]=true
m.locations[5]="奥妮克希亚的巢穴";m.wait(75)
Held[5]=nil;m.wait(20)
assert(#m.posts==2 and F.arrival.last.why=="late" and m.told("奥妮克希亚的巢穴")==0)

-- CASE A loading screen outlasts the minute for a pending line
local m=formRaid("raid",nil,20)
m.update(2,"海加尔峰")
advance(.6)
fire("PLAYER_LEAVING_WORLD")
m.wait(65)
fire("PLAYER_ENTERING_WORLD",false,false)
advance(8)
assert(#m.posts==0 and F.arrival.last.why=="late")

-- CASE What raid chat turns down the player still sees
local m=formRaid("raid",nil,20)
local send=C_ChatInfo.SendChatMessage
local function enter(i,raid) m.locations[i]=raid;advance(6) end
-- The client reports a refusal by an event and never by an error, during the call or just after.
C_ChatInfo.SendChatMessage=function() fire("ADDON_ACTION_BLOCKED","ForeverLens","UNKNOWN()") end
enter(2,"海加尔峰")
assert(#m.posts==0 and m.told("Else-Realm 首位进入 海加尔峰")==1 and F.arrival.last.why=="refused" and not F.share.resting)
C_ChatInfo.SendChatMessage=function() C_Timer.After(.1,function() fire("ADDON_ACTION_BLOCKED","ForeverLens","UNKNOWN()") end) end
enter(1,"深穴")
assert(m.told("First 首位进入 深穴")==1 and F.arrival.last.why=="refused" and F.share.refusals==2)
-- Somebody else's refusal is none of our business.
C_ChatInfo.SendChatMessage=send
fire("GROUP_LEFT",1);for i=1,20 do m.locations[i]="City" end
fire("GROUP_ROSTER_UPDATE");advance(4)
m.locations[5]="海加尔峰";advance(3.9)
fire("ADDON_ACTION_BLOCKED","OtherAddon","UNKNOWN()")
advance(2)
assert(#m.posts==1 and F.arrival.last.why=="sent" and F.arrival.last.back and F.share.refusals==2)
-- Sent, and nothing appears in raid chat.
m.echo=nil
m.locations[6]="深穴";advance(12)
assert(#m.posts==2 and m.told("Guest6 首位进入 深穴")==1 and F.arrival.last.why=="refused")

-- CASE Entry notification selector starts with raid chat and a new character follows the last choice
local m=formRaid("other")
F.open("settings")
local s=F.ui.settings
local names={}
for i,b in ipairs(s.arrival.items) do names[i]=b.caption.text end
assert(table.concat(names," / ")=="团队 / 仅自己 / 关闭")
assert(not F.ui.menu and s:IsVisible() and F.db.arrival=="raid" and s.arrival.items[1].bg.shown and F.ui.nav.settings.here.shown)
click(s.arrival.items[2]);assert(F.db.arrival=="private" and s.arrival.items[2].bg.shown)
click(s.arrival.items[3]);assert(F.db.arrival=="off" and s.arrival.items[3].bg.shown)
click(s.arrival.items[1]);assert(F.db.arrival=="raid" and s.arrival.items[1].bg.shown)
advance(1)
m.update(1,"Hyjal Summit")
assert(#m.posts==0)
advance(6)
assert(#m.posts==1 and m.posts[1]=="[ForeverLens] First 首位进入 海加尔峰")
m.update(2,"Hyjal Summit")
advance(4)
assert(#m.posts==1 and ForeverLensDB.arrival=="raid")
F.remember()
local kept=F.account
assert(kept.settings.arrival=="raid" and F.setup(nil,kept).arrival=="raid")

-- CASE The old default moves to raid chat once and every choice stays
setup()
assert(F.db.arrival=="raid" and F.db.arrivalMoved)
-- 1.6 saved "private" for everybody who had not chosen anything.
local old=F.setup({arrival="private"},{})
assert(old.arrival=="raid" and old.arrivalMoved)
assert(F.setup({arrival="off"},{}).arrival=="off" and F.setup({arrival="raid"},{}).arrival=="raid")
assert(F.setup({},{}).arrival=="raid" and F.setup({arrival="loud"},{}).arrival=="raid")
-- Chosen after that, it stays.
old.arrival="private"
assert(F.setup(old,{}).arrival=="private")
F.remember()
local kept=F.account
-- What was chosen last is what a new character gets, and a character that never chose.
assert(kept.settings.arrival=="private")
assert(F.setup(nil,kept).arrival=="private" and F.setup({arrival="private"},kept).arrival=="private" and F.setup({arrival="raid"},kept).arrival=="raid")
kept.settings.arrival="off"
assert(F.setup(nil,kept).arrival=="off" and F.setup({arrival="private"},kept).arrival=="off")
kept.settings.arrival="loud"
assert(F.setup(nil,kept).arrival=="raid" and F.setup({arrival="private"},kept).arrival=="raid")
-- The two other switches that came with 1.7.0 are on.
assert(F.db.gameMeter and F.db.foldAway and F.setup({gameMeter=false,foldAway=false},{}).gameMeter==false and F.db.foldAway==false)

-- CASE The first time the addon tells that it speaks in the player's name
local m=formRaid(nil,nil,20)
assert(F.db.arrival=="raid" and F.account.spoken and m.told("用的是你的名字")==1 and m.told("/fl settings")==1)
fire("GROUP_ROSTER_UPDATE");m.locations[2]="海加尔峰";advance(8)
assert(#m.posts==1 and m.told("用的是你的名字")==1)
-- The next character of the account and the next login know it.
local kept=F.account
F.setup(nil,kept);assert(F.account.spoken)
F.setup(nil,{});assert(not F.account.spoken)
-- With hidden names or with "just me" nothing is posted, so there is nothing to tell.
F.db.hideNames=true
fire("GROUP_ROSTER_UPDATE");advance(4)
assert(not F.account.spoken)
F.db.hideNames=false;F.arrival.set("private");advance(4)
assert(not F.account.spoken and m.told("用的是你的名字")==1)
F.arrival.set("raid");advance(4)
assert(F.account.spoken and m.told("用的是你的名字")==2)

-- CASE A flipped switch tells the module that has to act on it
local told={}
setup();F.open("settings")
F.applied.gameMeter=function(on) told[#told+1]="meter "..tostring(on) end
F.applied.foldAway=function(on) told[#told+1]="fold "..tostring(on) end
local s=F.ui.settings.switches
click(s.gameMeter);click(s.gameMeter.row);click(s.foldAway)
assert(table.concat(told,", ")=="meter false, meter true, fold false" and not F.db.foldAway and F.db.gameMeter)

-- CASE One team notice suppresses the other copies across locales
local m=formRaid("raid")
m.update(2,"海加尔峰")
fire("CHAT_MSG_RAID",SECRET)
fire("CHAT_MSG_RAID_LEADER","[ForeverLens] Else-Realm was first to enter Hyjal Summit")
advance(11)
assert(#m.posts==0)
m.update(1,"深穴")
fire("CHAT_MSG_RAID","other")
advance(5)
assert(#m.posts==1 and m.posts[1]:find("First",1,true))

-- CASE A delayed echo from the entrant cancels the next speaker before it sends
local m=formRaid("raid")
m.mine=1
m.update(3,"海加尔峰")
advance(.75)
assert(#m.posts==0)
fire("CHAT_MSG_RAID","[ForeverLens] Third was first to enter Hyjal Summit")
m.wait(30)
assert(#m.posts==0)

-- CASE The entrant speaks first even in slot forty and late slots cancel on receipt
local m=formRaid("raid",nil,40)
m.mine=40
m.update(40,"City")
m.enter(2981,"海加尔峰")
advance(2.5)
assert(#m.posts==1 and m.posts[1]=="[ForeverLens] Guest40 首位进入 海加尔峰")
advance(12)
m.update(1,"深穴")
fire("CHAT_MSG_RAID_LEADER","[ForeverLens] First was first to enter The Barrow Deeps")
m.wait(30)
assert(#m.posts==1)

-- CASE An early echo cancels a future announcement even from the last slot
local m=formRaid("raid",nil,40)
m.mine=40
m.update(40,"City")
fire("CHAT_MSG_RAID","[ForeverLens] Third was first to enter Hyjal Summit")
advance(1)
m.update(3,"海加尔峰")
m.wait(30)
assert(#m.posts==0)

-- CASE A line of another client counts in any language and a line sent by hand does not
local m=formRaid("raid",nil,20)
m.mine=20
-- Written by hand, or about another raid.
m.locations[2]="海加尔峰";advance(1)
fire("CHAT_MSG_RAID","[ForeverLens] 海加尔峰今晚 20:00 开")
fire("CHAT_MSG_RAID","[ForeverLens] First 首位进入 深穴")
fire("CHAT_MSG_RAID","[月蚀女祭司] Else-Realm 首位进入 海加尔峰")
m.wait(20)
assert(#m.posts==1 and m.posts[1]:find("Else-Realm 首位进入 海加尔峰",1,true))
-- The raid that was named above is settled.
m.locations[1]="深穴";m.wait(20)
assert(#m.posts==1)
-- A language this client does not know, after its own first sight and before it.
m.locations[5]="奥妮克希亚的巢穴";advance(1)
fire("CHAT_MSG_RAID","[ForeverLens] Guest5 이 가장 먼저 입장했습니다 · 오닉시아의 둥지")
m.wait(20)
assert(#m.posts==1 and F.arrival.last.why=="heard")
fire("GROUP_LEFT",1);for i=1,20 do m.locations[i]="City" end
fire("GROUP_ROSTER_UPDATE");advance(4)
fire("CHAT_MSG_RAID_LEADER","[ForeverLens] Else betrat als Erstes Hyjalgipfel");advance(1)
m.locations[2]="海加尔峰";m.wait(20)
assert(#m.posts==1)

-- CASE The ground before the door has the name of the raid
local m=formRaid("raid",nil,20)
GetRealZoneText=function() return "奥妮克希亚的巢穴" end
for i=1,8 do m.locations[i]="奥妮克希亚的巢穴";advance(.5) end
advance(10)
assert(#m.posts==0)
GetRealZoneText=function() return "尘泥沼泽" end
advance(.3)
assert(#m.posts==0)

-- CASE Switching off cancels the pending post and the roster sampler
local m=formRaid("raid")
m.update(2,"海加尔峰")
F.open("settings")
local s=F.ui.settings.arrival
click(s.items[3])
local n,calls=#Chats,m.checks
m.update(2,"City")
advance(7)
assert(#m.posts==0 and #Chats==n and m.checks==calls and F.db.arrival=="off" and s.items[3].bg.shown)
click(s.items[2])
advance(.5)
m.locations[2]="深穴"
advance(6)
assert(#Chats==n+1 and #m.posts==0 and F.db.arrival=="private")

-- CASE Hidden names and chat restrictions cannot produce a public identity
local m=formRaid("raid")
F.db.hideNames=true
m.update(2,"海加尔峰")
advance(3)
assert(not Chats[#Chats]:find("Else") and Chats[#Chats]:find("已有成员进本"))
F.db.hideNames=false
m.update(1,"深穴")
-- A boss fight. Nobody looks at the roster, and nothing is said.
Restriction=true
local last=m.checks
advance(3)
assert(last==m.checks and #m.posts==0)
Restriction=false;advance(4)
assert(#m.posts==1 and m.posts[1]:find("First 首位进入 深穴",1,true))
C_ChatInfo.SendChatMessage=function() error("blocked") end
m.update(2,"奥妮克希亚的巢穴")
advance(5)
assert(#m.posts==1 and Chats[#Chats]:find("Else-Realm",1,true))

-- CASE The instance channel cannot be substituted for raid chat
local m=formRaid("raid")
LE_PARTY_CATEGORY_INSTANCE=2
IsInGroup=function(category) return category==2 end
local before=#Chats
m.update(1,"深穴")
advance(4)
assert(#m.posts==0 and #Chats==before)

-- CASE The other clients are told a raid and a number and never a name
local m=formRaid("raid",nil,20)
m.mine=20
-- What was before this client came, and the raid somebody is entering, at the first sight of them.
m.locations[2]="海加尔峰";advance(1.1)
assert(#m.mail==2 and m.mail[1]:match("^A1 0 0 %d+$") and m.mail[2]:match("^A1 2981 1 %d+$"))
-- Its own word comes back: the channel works. One more client was there before, and its line would
-- come two seconds after its word.
fire("CHAT_MSG_ADDON","ForeverLens","A1 2981 2 100001","RAID","Guest9")
fire("CHAT_MSG_ADDON","OtherAddon","A1 2981 3 2","RAID","Guest9")
fire("CHAT_MSG_ADDON","ForeverLens","A1 2981 3 3","WHISPER","Guest9")
fire("CHAT_MSG_ADDON","ForeverLens","A1 9999 3 4","RAID","Guest9")
fire("CHAT_MSG_ADDON","ForeverLens","A1 0 3 5","RAID","Guest9")
fire("CHAT_MSG_ADDON","ForeverLens","A1 2981 4 6","RAID","Guest9")
fire("CHAT_MSG_ADDON","ForeverLens",SECRET,"RAID","Guest9")
advance(3.1);assert(#m.posts==0)
advance(.5);assert(#m.posts==1 and #m.mail==2)

-- CASE Without an answer on the addon channel the order of the roster decides
local m=formRaid("raid",nil,20)
m.radio,m.mine=nil,7
m.locations[2]="海加尔峰";advance(10)
assert(#m.posts==0)
advance(2);assert(#m.posts==1 and m.posts[1]:find("Else-Realm 首位进入",1,true))

-- CASE After a fight or a loading screen the others are asked again
local m=formRaid("raid",nil,20)
local function word(text) fire("CHAT_MSG_ADDON","ForeverLens",text,"RAID","Guest9") end
m.locations[2]="海加尔峰";advance(1.1)
-- The fight at the door ends for everybody at once. Another client says its word again and goes first.
Combat=true;fire("PLAYER_REGEN_DISABLED");m.wait(10)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(.2)
assert(#m.mail==3 and m.mail[3]==m.mail[2])
word("A1 2981 1 100000");advance(2.5)
assert(#m.posts==0)
word("A1 2981 3 0");m.wait(20)
assert(#m.posts==0 and F.arrival.last.why=="tonight")
m.locations[1]="深穴";advance(1.1)
fire("PLAYER_LEAVING_WORLD");advance(8);fire("PLAYER_ENTERING_WORLD",false,false);advance(1.9)
assert(#m.posts==0 and #m.mail==5)
advance(.5);assert(#m.posts==1 and m.posts[1]:find("First 首位进入 深穴",1,true))

-- CASE Whoever comes later is told which raids were entered and stays quiet
local m=formRaid("raid",nil,20)
local function word(text) fire("CHAT_MSG_ADDON","ForeverLens",text,"RAID","Guest9") end
local function answers(text)
    local n=#m.mail
    word(text);advance(.2)
    return table.concat(m.mail,", ",n+1)
end
assert(answers("A1 0 0 500000")=="" and answers("A1 2981 1 500000")=="")
m.locations[2]="海加尔峰";m.wait(10)
assert(#m.posts==1)
-- The first one comes out again. Everybody who asks learns how long that is ago, about this raid only.
m.locations[2]="City";m.wait(90)
assert(answers("A1 0 0 500000")=="A1 2981 3 90",m.mail[#m.mail])
assert(answers("A1 2981 0 500000"):match("^A1 2981 3 9%d$") and answers("A1 249 2 500000")=="")
-- Somebody inside whom nobody saw go in: a client that saw it may be about to speak, for two minutes.
fire("GROUP_LEFT",1);m.locations[4]="深穴";fire("GROUP_ROSTER_UPDATE");advance(2)
assert(F.arrival.last.why=="inside" and answers("A1 0 0 500000")=="" and answers("A1 3052 1 500000")=="")
m.wait(120);assert(answers("A1 0 0 500000")=="A1 3052 3 0")
-- A boss of tonight may have been fought with another group.
fire("GROUP_LEFT",1);m.locations[4]="City";F.arrival.joined=nil
F.db.pulls={{n=1,encounter=3349,result="wipe",map=2981,when=time()-1200}}
fire("GROUP_ROSTER_UPDATE");m.wait(200)
assert(F.arrival.last.why=="tonight" and answers("A1 0 0 500000")=="")
-- On the other side: the answer comes at once, or only when this client is about to speak.
F.db.pulls={}
fire("GROUP_LEFT",1);fire("GROUP_JOINED",1);advance(1)
assert(m.mail[#m.mail]:match("^A1 0 0 %d+$"))
word("A1 2981 3 600");m.locations[2]="海加尔峰";m.wait(20)
m.locations[1]="深穴";advance(2);word("A1 3052 3 45");m.wait(20)
assert(#m.posts==1 and F.arrival.last.why=="tonight")
-- What was told holds for half an hour after somebody was inside, and an older answer means nothing.
word("A1 249 3 1801");m.locations[5]="奥妮克希亚的巢穴";m.wait(10)
assert(#m.posts==2)
for i=1,20 do m.locations[i]="City" end
m.wait(1700);m.locations[6]="海加尔峰";m.wait(10);assert(#m.posts==2)
-- Off is off: no question, no answer.
F.arrival.set("off");fire("GROUP_LEFT",1)
local n=#m.mail
fire("GROUP_JOINED",1);advance(2);word("A1 2981 3 0");word("A1 0 0 500000");m.wait(20)
assert(#m.mail==n)

-- CASE A reload keeps which raids were entered and no name, and a new group begins anew
local m=formRaid("raid",nil,20)
-- What a reload leaves behind: a new client, the old settings, the old group.
local function reload(seconds)
    fire("PLAYER_LEAVING_WORLD");fire("PLAYER_LOGOUT")
    local kept=F.db.entered
    fire("GROUP_LEFT",1);assert(not F.db.entered)
    F.db.entered,F.arrival.joined=kept,nil
    advance(seconds or 5);fire("PLAYER_ENTERING_WORLD",false,true);advance(3)
    return kept
end
assert(not reload())
m.locations[2]="海加尔峰";m.wait(10);m.locations[2]="City";m.wait(60)
assert(#m.posts==1)
local kept=reload()
assert(kept["2981"]==time()-68 and not next(kept,"2981") and type(next(kept))=="string",kept["2981"])
m.locations[1]="海加尔峰";m.wait(20)
assert(#m.posts==1 and F.arrival.last.why=="tonight")
-- Out for another twenty minutes, and the clock goes on through a second reload.
m.locations[1]="City";m.wait(1200);reload();m.wait(500)
m.locations[4]="海加尔峰";m.wait(20);assert(#m.posts==1)
m.locations[4]="City";m.wait(1200);reload();m.wait(700)
m.locations[5]="海加尔峰";m.wait(20);assert(#m.posts==2 and m.posts[2]:find("Guest5",1,true))
-- Four at once: nobody was named, and the next one is not the first either.
for i=6,9 do m.locations[i]="深穴" end;m.wait(10)
for i=6,9 do m.locations[i]="City" end;m.wait(60)
assert(#m.posts==2 and F.arrival.last.why=="many")
reload();m.locations[2]="深穴";m.wait(20);assert(#m.posts==2)
-- Switched off and on again the evening goes on.
for i=1,20 do m.locations[i]="City" end;advance(5)
F.arrival.set("off");advance(5);F.arrival.set("raid");advance(3)
m.locations[4]="深穴";m.wait(20);assert(#m.posts==2)
-- Another group, and whatever a broken file has in this place.
m.locations[4]="City";fire("GROUP_LEFT",1);fire("GROUP_JOINED",1);advance(3)
assert(F.arrival.joined and not F.db.entered)
m.locations[3],m.locations[4]="City","深穴";m.wait(20);assert(#m.posts==3)
assert(F.setup({entered=5},{}).entered==nil and F.setup({entered={["2981"]="x",["1"]=5}},{}).entered)
fire("GROUP_LEFT",1);F.arrival.joined=nil
F.db.entered={["2981"]="x",["1"]=5,[7]=1};fire("GROUP_ROSTER_UPDATE");advance(3)

-- CASE While chat is locked a click opens the copy box and a refused line does not count as sent
setup()
local sent={}
IsInRaid=function() return true end
local say=function(text) sent[#sent+1]=text end
C_ChatInfo.SendChatMessage=say
SlashCmdList.FOREVERLENS("guide 3341")
local p=F.ui.tactics
Held[5]=true;F.draw()
assert(p.send.enabled and F.share.locked() and not F.share.ready(p.brief))
click(p.send)
assert(#sent==0 and p.clip.shown and p.clip.edit.selected==p.brief and p.send.enabled and not F.share.resting)
p.clip:Hide();Held[5]=nil
click(p.send);assert(#sent==1 and not p.clip.shown and F.share.resting and not p.send.enabled)
-- The client turns it down only now. Nothing went out, so there is nothing to wait for.
fire("ADDON_ACTION_BLOCKED","OtherAddon","UNKNOWN()");assert(not p.clip.shown and F.share.resting)
fire("ADDON_ACTION_BLOCKED","ForeverLens","UNKNOWN()")
assert(p.clip.shown and p.clip.edit.selected==p.brief and p.send.enabled and not F.share.resting)
p.clip:Hide()
C_ChatInfo.SendChatMessage=function() fire("ADDON_ACTION_FORBIDDEN","ForeverLens","UNKNOWN()") end
click(p.send);assert(p.clip.shown and p.send.enabled and not F.share.resting and F.share.refusals==2)
-- Long after a line that went out another one of our calls is refused. The line stays sent.
C_ChatInfo.SendChatMessage=say
p.clip:Hide();click(p.send);advance(2)
fire("ADDON_ACTION_BLOCKED","ForeverLens","UNKNOWN()")
assert(#sent==2 and not p.clip.shown and F.share.refusals==2)
advance(2);assert(p.send.enabled)

-- CASE The button of a report opens the copy box while chat is locked and after a refusal
setup()
local sent={}
C_ChatInfo.SendChatMessage=function(text) sent[#sent+1]=text end
Zone,InstanceID="raid",2981
local name,s="月蚀女祭司",F.sample()
start(name);advance(s.duration)
feed(1,name,s)
finish(name,0);advance(8)
IsInRaid=function() return true end
F.open("Overview")
local b,box=F.sections.Overview.frame.layouts.wipe.strip.send,F.menus.clip
Held[5]=true;F.draw()
assert(b.shown and b.enabled)
click(b)
assert(#sent==0 and F.ui.menu=="clip" and box.frame.edit.text==b.sentence)
F.closeMenu();Held[5]=nil;F.draw()
click(b);assert(#sent==1 and not F.ui.menu and not b.enabled)
fire("ADDON_ACTION_BLOCKED","ForeverLens","UNKNOWN()")
assert(F.ui.menu=="clip" and box.frame.edit.text==b.sentence and b.enabled)

-- CASE The test page says what the notice did and what the client tells of the raid
local function row(order) for _,r in ipairs(F.lab.rows) do if r.order==order then return r.fn() end end error(order) end
assert(row(130)=="发 0 · 收到自己的 0，最慢 — 秒 · 收到别人的 0",row(130))
local m=formRaid("raid",nil,20)
assert(row(110)=="还没有人进本" and row(100):find("现在能发 · 生效的限制：无",1,true))
m.offline[4],m.offline[5],m.locations[6]=true,true,nil
for i=7,10 do m.near[i]=true end
assert(row(120)=="20 人 · 有区域 17 · 没区域 1 · 离线 2 · 在身边 5",row(120))
assert(row(121)=="— · none 0 · 名单里：Road",row(121))
m.echo,m.radio=3,.4
m.locations[2]="海加尔峰";advance(4)
WallClock="21:42"
assert(row(110):find("海加尔峰 · 发了，团队频道里没看到",1,true),row(110))
advance(3)
local text,tone=row(110)
assert(text=="21:42  海加尔峰 · 发出去了" and tone=="green" and not text:find("Else",1,true))
for i=21,26 do m.names[i],m.locations[i]="Late"..i,"深穴" end
fire("GROUP_ROSTER_UPDATE");advance(1)
assert(row(110)=="21:42  深穴 · 6 人已在里面，不知道谁先",row(110))
assert(row(122)=="1 次 · 其中 0 次有事件",row(122))
-- One query, the vote and the lone observer's check. Just one public line.
assert(#m.posts==1 and m.mail[2]==m.mail[3] and #m.mail==3)
assert(row(130)=="发 3 · 收到自己的 3，最慢 0.4 秒 · 收到别人的 0",row(130))
Held[5]=true
assert(row(100):find("现在发不了 · 生效的限制：聊天",1,true))
F.arrival.set("off")
assert(row(110)=="21:42  深穴 · 6 人已在里面，不知道谁先")
-- The buffs of the others. One has a flask, two have food, one is hidden, the rest have none.
Held[5]=nil
local buffs={raid1={17627,465},raid2={24799},raid5={19710,17628},raid6={SECRET}}
C_UnitAuras={GetBuffDataByIndex=function(unit,n,filter)
    assert(filter=="HELPFUL" and unit~="raid3")
    local id=buffs[unit] and buffs[unit][n]
    return id and {spellId=id} or nil
end}
assert(row(140)=="25 人中能读 3 人，被隐藏 1 人 · 合剂 2 · 食物 2",row(140))
Combat=true;assert(row(140)=="战斗中不读");Combat=false
m.active=false
assert(row(120)=="不在团队里" and row(140)=="不在团队里")
-- The page draws every row without a name of a member.
m.active=true;F.open("lab")
for _,region in ipairs(UIObjects) do
    local t=region.text or ""
    for _,name in ipairs(m.names) do assert(not t:find(name.." ",1,true) and t~=name,t) end
end
