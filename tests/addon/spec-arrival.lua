-- CASE A complete empty roster followed by a single entry is private by default
local m=formRaid()
assert(F.db.arrival=="private")
local before=#Chats
m.update(2,"海加尔峰")
assert(#Chats==before+1 and Chats[#Chats]:find("Else-Realm 首位进入 海加尔峰",1,true))
m.update(1,"海加尔峰")
m.update(2,"Road")
m.update(1,"Road")
m.update(3,"海加尔峰")
advance(12)
assert(#Chats==before+1 and #m.posts==0)
m.update(1,"深穴")
assert(#Chats==before+2 and Chats[#Chats]:find("First 首位进入 深穴",1,true))
fire("GROUP_LEFT")
m.update(1,"Road")
m.update(2,"深穴")
assert(#Chats==before+3 and Chats[#Chats]:find("Else-Realm",1,true))

-- CASE Monitoring also sees the local player before their roster zone refreshes
local m=formRaid()
Zone,InstanceID="raid",2981
fire("PLAYER_ENTERING_WORLD")
advance(1)
local found=0
for _,text in ipairs(Chats) do if text:find("Third 首位进入 海加尔峰",1,true) then found=found+1 end end
assert(found==1 and #m.posts==0)
m.update(3,"海加尔峰")
fire("PLAYER_ENTERING_WORLD",false,true)
advance(3)
assert(#m.posts==0)

-- CASE Initial occupants ties and unreadable locations do not produce a first name
local m=formRaid("raid","海加尔峰")
local n=#Chats
m.update(2,"City")
m.update(3,"海加尔峰")
m.locations[1]="深穴"
m.update(2,"深穴")
m.update(2,"City")
m.update(1,"City")
m.update(1,"深穴")
m.update(3,SECRET)
m.update(3,"奥妮克希亚的巢穴")
advance(5)
assert(#m.posts==0 and #Chats==n and Violations==0)

-- CASE A member who was already inside upon joining is not reported
local m=formRaid("raid")
m.names[4]="Late"
m.update(4,"深穴")
m.update(3,"深穴")
m.names[2]=SECRET
m.update(2,"海加尔峰")
m.names[2]="|cffffffPlayer"
m.update(1,"奥妮克希亚的巢穴")
advance(6)
assert(#m.posts==0 and Violations==0)

-- CASE Entry notification selector persists per character with a private default for new characters
local m=formRaid("other")
F.open("settings")
local s=F.ui.settings
assert(not F.ui.menu and s:IsVisible() and s.arrival.items[1].bg.shown and F.ui.nav.settings.here.shown)
click(s.arrival.items[2])
assert(F.db.arrival=="raid" and s.arrival.items[2].bg.shown)
m.update(1,"Hyjal Summit")
assert(#m.posts==0)
advance(2)
assert(#m.posts==1 and m.posts[1]=="[ForeverLens] First 首位进入 海加尔峰")
m.update(2,"Hyjal Summit")
advance(4)
assert(#m.posts==1 and ForeverLensDB.arrival=="raid")
F.remember()
local kept=F.account
assert(not kept.settings.arrival)
assert(F.setup(nil,kept).arrival=="private" and F.setup(ForeverLensDB,kept).arrival=="raid")

-- CASE One team notice suppresses the other copies across locales
local m=formRaid("raid")
m.update(2,"海加尔峰")
fire("CHAT_MSG_RAID",SECRET)
fire("CHAT_MSG_RAID_LEADER","[ForeverLens] Else-Realm was first to enter Hyjal Summit")
advance(11)
assert(#m.posts==0)
m.update(1,"深穴")
fire("CHAT_MSG_RAID","other")
advance(2)
assert(#m.posts==1 and m.posts[1]:find("First",1,true))

-- CASE A delayed echo from the entrant cancels the next speaker before it sends
local m=formRaid("raid")
m.mine=1
m.update(3,"海加尔峰")
advance(.75)
assert(#m.posts==0)
fire("CHAT_MSG_RAID","[ForeverLens] Third was first to enter Hyjal Summit")
advance(30)
assert(#m.posts==0)

-- CASE The entrant speaks first even in slot forty and late slots cancel on receipt
local m=formRaid("raid")
for i=4,40 do m.names[i]="Guest"..i; m.locations[i]="City" end
m.mine=40
m.update(40,"City")
m.update(40,"海加尔峰")
advance(.35)
assert(#m.posts==1 and m.posts[1]=="[ForeverLens] Guest40 首位进入 海加尔峰")
advance(12)
m.update(1,"深穴")
fire("CHAT_MSG_RAID_LEADER","[ForeverLens] First was first to enter The Barrow Deeps")
advance(30)
assert(#m.posts==1)

-- CASE An early echo cancels a future announcement even from the last slot
local m=formRaid("raid")
for i=4,40 do m.names[i]="Guest"..i; m.locations[i]="City" end
m.mine=40
m.update(40,"City")
fire("CHAT_MSG_RAID","[ForeverLens] Third was first to enter Hyjal Summit")
advance(1)
m.update(3,"海加尔峰")
advance(30)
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
click(s.items[1])
advance(.5)
m.locations[2]="深穴"
advance(3)
assert(#Chats==n+1 and #m.posts==0 and F.db.arrival=="private")

-- CASE Hidden names and chat restrictions cannot produce a public identity
local m=formRaid("raid")
F.db.hideNames=true
m.update(2,"海加尔峰")
assert(not Chats[#Chats]:find("Else") and Chats[#Chats]:find("已有成员进本"))
F.db.hideNames=false
m.update(3,"深穴")
Combat=true; fire("PLAYER_REGEN_DISABLED")
local last=m.checks
advance(3)
assert(last==m.checks and #m.posts==0)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(1)
C_ChatInfo.SendChatMessage=function() error("blocked") end
m.update(2,"奥妮克希亚的巢穴")
advance(2)
assert(#m.posts==0 and Chats[#Chats]:find("Else-Realm",1,true))

-- CASE The instance channel cannot be substituted for raid chat
local m=formRaid("raid")
LE_PARTY_CATEGORY_INSTANCE=2
IsInGroup=function(category) return category==2 end
local before=#Chats
m.update(1,"深穴")
advance(4)
assert(#m.posts==0 and #Chats==before)
