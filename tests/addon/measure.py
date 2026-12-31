"""Exercise the packaged Lua UI and emit distinct text boxes for measureAddon.mjs.

Uses the same TOC, locale dictionaries and mock game surface as run.py. No client,
profile or log files are read. The browser applies the target root scales later.

Three layout rules are checked here, on every view, before any text is measured:
a text box stays inside the window, no two visible text boxes share space, and
no click target shares space with another frame of its own level that takes the
pointer. With the first two true, a label that fits its own box cannot run into a
neighbour. The third is there because the client alone decides which of two
frames on one level gets a click, and this mock calls a button's script directly.
"""
import argparse
import json
import re
from preview import FRESH, MAGE
from run import ADDON, LANGUAGES, SUB_ADDONS, launch

# Collect inside Lua rather than round-tripping a full frame tree through lupa for
# every boss. Keep the view name and the first occurrence of each layout/text pair.
COLLECT = """
local ui,sections=F.ui,F.sections
local seen,samples,flagged,issues={},{},{},{}
local function issue(view,kind,text)
    local key=kind.."#"..text
    if flagged[key] then return end
    flagged[key]=true
    issues[#issues+1]={view,kind,text}
end
-- A box for a name from the game may cut it. The words of the addon in that box have to fit,
-- also with a number in them or several in a row.
local own,counted={},{}
for word in pairs(Words) do
    own[word]=true
    if word:find("%%[%d.]*[df]") and not word:find("%%s") then
        local pattern=word:gsub("[%^%$%(%)%.%[%]%*%+%-%?]","%%%0"):gsub("%%%%?[%d.%%]*[df]","[%%d.,]+"):gsub("%%%%%%%%","%%%%")
        counted[#counted+1]="^"..pattern.."$"
    end
end
local function ours(text)
    local mine=false
    for part in text:gsub("%s*·%s*","\\n"):gmatch("[^\\n]+") do
        local known=own[part]
        for _,pattern in ipairs(known and {} or counted) do known=known or part:find(pattern)~=nil end
        if not known and part:find("[^%d%s.,:%%/+–≈-]") then return false end
        mine=mine or known
    end
    return mine
end
local function collect(view,root)
    root=root or ui.root
    assert(root.shown and Violations==0, view)
    -- Scale, origin, the popover (or window) the object is drawn in, and its frame level.
    local placed={[root]={1,0,0,root,root.level or 1}}
    local boxes,targets={},{}
    for i=root.id+1,#UIObjects do
        local t=UIObjects[i]
        local p=placed[t.parent]
        if p and t.shown and t.alpha~=0 then
            local scale=p[1]*(t.scale or 1)
            local x,y=p[2]+(t.x or 0)*p[1],p[3]+(t.y or 0)*p[1]
            -- A frame is one level above its parent unless it was given a level.
            local frame=t.kind=="Button" or t.kind=="EditBox" or t.kind=="Frame"
            placed[t]={scale,x,y,t.level and t or p[4],frame and (t.level or p[5]+1) or p[5]}
            -- Buttons and fields take the pointer, disabled or not. A plain frame does when asked to.
            if frame and t.mouseEnabled~=false and (t.kind~="Frame" or t.mouseEnabled) and t.w>0 and t.h>0 then
                targets[#targets+1]={x,y,x+t.w*scale,y+t.h*scale,placed[t][5],t}
            end
            if t.text and t.text~="" and (t.kind=="text" or t.kind=="EditBox") then
                local w,h=t.w*scale,t.h*scale
                if x<-.5 or y<-.5 or x+w>root.w+.5 or y+h>root.h+.5 then issue(view,"outside",t.text) end
                boxes[#boxes+1]={x,y,x+w,y+h,placed[t][4],t.text}
                local size=t.size or 13
                local key=table.concat({t.text,t.w,t.h,size,scale,t.wrap and 1 or 0,t.maxLines or 0},"#")
                -- A name from the game may be cut with an ellipsis. Its box still may not touch another.
                if not seen[key] and (not t.elide or ours(t.text)) then
                    seen[key]=true
                    samples[#samples+1]={view,t.text,t.w,t.h,size,scale,t.wrap==true,t.maxLines or 0}
                end
            end
        end
    end
    for i=1,#boxes do
        local a=boxes[i]
        for j=i+1,#boxes do
            local b=boxes[j]
            if a[5]==b[5] and a[1]<b[3]-.5 and b[1]<a[3]-.5 and a[2]<b[4]-.5 and b[2]<a[4]-.5 then
                issue(view,"overlap",a[6].."  |  "..b[6])
            end
        end
    end
    local function describe(c)
        local t=c[6]
        local caption=t.caption and t.caption.text or ""
        if caption=="" then caption=t.tip and t.tip:match("^[^%c]*") or "" end
        return string.format("%s %q %dx%d at %d,%d",t.kind,caption,c[3]-c[1],c[4]-c[2],c[1],c[2])
    end
    for i=1,#targets do
        local a=targets[i]
        for j=i+1,#targets do
            local b=targets[j]
            -- Two targets that do the same thing may share space: either one is the right one.
            local same=a[6].scripts.OnClick and a[6].scripts.OnClick==b[6].scripts.OnClick
                and a[6].enabled and b[6].enabled
            if a[5]==b[5] and not same and a[1]<b[3]-.5 and b[1]<a[3]-.5 and a[2]<b[4]-.5 and b[2]<a[4]-.5 then
                issue(view,"pointer",describe(a).."  |  "..describe(b))
            end
        end
    end
end
"""
SCENARIOS = """
Zone,InstanceID="raid",2981
setup()
F.showDemo()
""" + COLLECT + """
local function wheel(frame,steps)
    for _=1,steps do frame.scripts.OnMouseWheel(frame,-1) end
end
local function open(tab)
    F.open(tab)
    collect(tab)
end

-- Every report tab, both variants, each member's breakdown and each death.
local function report(tag)
    local p=ui.report
    assert(p.shown and p.tabs.Overview.shown, tag)
    for _,key in ipairs(F.tabs) do
        click(p.tabs[key])
        collect(tag.." "..key)
        if key=="Overview" then
            local layouts=sections.Overview.frame.layouts
            if layouts.kill and layouts.kill.shown then
                wheel(layouts.kill,20)
                collect(tag.." overview end")
            end
        elseif key=="EnemyDamageTaken" then
            local v=sections.Ranking.frame
            for _,button in ipairs({v.split,v.toTeam}) do
                if button==v.toTeam or v.canSplit then click(button) end
                collect(tag.." enemies")
                for _,b in ipairs(v.rows) do
                    if b.shown then
                        click(b)
                        if v.detail.members.shown then click(v.detail.members) end
                        collect(tag.." enemy members")
                        if v.detail.skills.shown then click(v.detail.skills); collect(tag.." enemy abilities") end
                    end
                end
            end
        elseif key=="Actions" then
            local v=sections.Actions.frame
            wheel(v.Interrupts.zone,20)
            wheel(v.Dispels.zone,20)
            collect(tag.." actions end")
        elseif key=="Deaths" then
            local v=sections.Deaths.frame
            for _,row in ipairs(v.roll.rows) do
                if row.shown then click(row); collect(tag.." death"); wheel(v.detail,20); collect(tag.." death end") end
            end
            wheel(v,20)
            collect(tag.." deaths end")
        else
            local box=p.variants[key]
            for n=1,box and 2 or 1 do
                if n==2 then click(box.items[2]); collect(tag.." "..key.." variant") end
                local v=sections.Ranking.frame
                for _,row in ipairs(v.rows) do
                    if row.shown then click(row); collect(tag.." "..key.." member") end
                end
                wheel(v,20)
                collect(tag.." "..key.." end")
            end
            if box then click(box.items[1]) end
        end
    end
    click(p.tabs.Overview)
end
local function menus(tag)
    open("settings")
    for _=1,3 do click(ui.settings.glance); collect(tag.." glance mode") end
    click(ui.settings.theme.items[2]); collect(tag.." light")
    click(ui.settings.theme.items[1])
    SlashCmdList.FOREVERLENS("logs")
    assert(ui.desktop.shown and ui.menu=="desktop")
    collect(tag.." logs")
    for _,link in ipairs(F.links) do F.copy.show(link.key); collect(tag.." address") end
    F.closeMenu()
    F.draw()
end
-- Every directory page, instance filter, boss and attempt.
local function home(tag)
    F.open("home")
    local v=F.pages.home.frame
    assert(v.shown and ui.view=="home")
    collect(tag.." home")
    for i=1,4 do click(v.next); collect(tag.." dungeons "..i) end
    for i=1,4 do click(v.prev) end
end
local function evening(tag)
    F.open("evening")
    local v=F.pages.evening.frame
    assert(v.shown and ui.view=="evening")
    collect(tag.." evening")
    for i=2,4 do click(v.filter.items[i]); collect(tag.." evening filter "..i) end
    click(v.filter.items[1])
    for _,b in ipairs(v.bosses) do
        for _,m in ipairs(b.shown and b.blocks or {}) do
            if m.shown and m.fight.id~=v.fight.id then click(m); collect(tag.." evening attempt") end
        end
    end
    wheel(v.list,20)
    collect(tag.." evening end")
end

-- A client that dresses the character brings poses, arrows and a hint. Without it there is the class art.
local create=CreateFrame
function CreateFrame(kind,...)
    local m=create(kind,...)
    if kind=="DressUpModel" then
        function m:SetUnit() return true end
        function m:TryOn() return 0 end
        function m:SetAnimation() end
    end
    return m
end
F.showBest(false)
CreateFrame=create
assert(ui.best.outfit and ui.best.poses[1].shown)
collect("best dressed")
ui.best.model.SetUnit=nil
F.open("Overview")
F.showBest(false)
assert(not ui.best.outfit)
collect("best")
click(ui.best.class)
collect("class picker")
click(F.menus.classes.frame.buttons[2])
collect("feral")
click(ui.best.modes.talents)
collect("talents")
click(ui.best.styles[2])
collect("talents pvp")
F.open("Overview")
report("demo")
F.open("enemyImport")
collect("enemy import")
local imported=F.pages.enemyImport.frame
imported.input:SetText("FLE1,Test boss,00:00:45,31,1;E,Guard #2,70001,1,5400,500,780;N,2,2;P,1482,Amber,500,0;P,1485,Teal,0,780;S,75,Auto Shot,500,0;S,99009,Slam,0,780;END")
collect("enemy pasted")
click(imported.load)
collect("enemy imported")
click(imported.taken.skills)
collect("enemy skills")
click(imported.remove)
for _,text in ipairs({"oops","FLE1,x"}) do
    imported.input:SetText(text)
    click(imported.load)
    collect("enemy retry")
end
-- What the companion app copied for one of the other two pages.
local manaText="FLM1,Boss,21:05:06,54,0,1;P,Heal,1487,1;S,17531,Potion,1610,190,1;END"
imported.input:SetText(spiritExample()); collect("spirits pasted as enemies")
imported.input:SetText(manaText); collect("mana pasted as enemies")
imported.input:SetText("")
click(imported.back)

SlashCmdList.FOREVERLENS("spirits")
local spirits=F.pages.spirits.frame
collect("spirit import")
for _,text in ipairs({"oops","FLW1,x"}) do
    spirits.input:SetText(text)
    click(spirits.load)
    collect("spirit retry")
end
spirits.input:SetText(spiritExample())
click(spirits.load)
collect("spirit details")
click(spirits.left.rows[3])
collect("spirit unknown")
click(spirits.remove)
click(spirits.tabs.items[1])
collect("spirit meter")
click(spirits.back)
open("mana")
local mana=F.pages.mana.frame
assert(mana.mine.veiled.shown)
click(mana.modes.items[2]); collect("team mana")
for _,row in ipairs(mana.team.rows) do
    if row.shown then click(row); collect("mana member") end
end
click(mana.team.detail.rows[1]); collect("mana source")
F.open("Overview")
menus("demo")
evening("demo")
open("lab")
F.open("Overview")

-- First use, logging states, combat and an unavailable meter.
F.leaveDemo()
open("mana")
click(mana.modes.items[1]); collect("personal mana first use")
click(mana.modes.items[2]); collect("team first use")
for _,text in ipairs({"hello","FLM1,Boss","FLM1,\1;END","FLM1,Boss;END"}) do
    mana.team.input:SetText(text)
    click(mana.team.load)
    assert(mana.team.error)
    collect("team refused")
end
F.db.hideNames=true
mana.team.input:SetText("FLM1")
collect("team pasted")
F.db.hideNames=nil
mana.team.input:SetText(spiritExample()); collect("spirits pasted as mana")
mana.team.input:SetText("FLE1,x"); collect("enemies pasted as mana")
mana.team.input:SetText("")
open("empty")
menus("empty")
home("empty")
evening("empty")
F.db.auto=false
F.draw()
collect("manual logging")
open("settings")
F.db.auto=true
Advanced="0"
Logging=false
advance(3)
SlashCmdList.FOREVERLENS("status")
open("basic log")
open("settings")
SlashCmdList.FOREVERLENS("log off")
open("paused log")
open("settings")
SlashCmdList.FOREVERLENS("log on")
Advanced="1"
advance(3)
Available=false
F.refresh(true)
open("no meter")
-- With its option off as well: the reason, and the step that turns it on.
MeterOption,F.db.gameMeter="0",false
F.open("home"); collect("home meter off")
F.open("evening"); assert(F.pages.evening.frame.blank.shown); collect("list meter off")
MeterOption,F.db.gameMeter="1",nil
Available=true
F.refresh(true)
Combat=true
fire("PLAYER_REGEN_DISABLED")
open("in combat")
open("settings")
F.openGuide("3341")
collect("guide in combat")
F.browse("loot")
collect("loot in combat")
Combat=false
fire("PLAYER_REGEN_ENABLED")
advance(3)

-- A result with no meter segment, then a full roster over many pulls.
local wild=F.encounters[3349]
start(wild.name)
advance(95)
finish(wild.name,0)
advance(1)
open("unmatched")
advance(30)
for id=1,15 do
    session(id,wild.name,90,40)
    F.results[id]={result=id%3==0 and "kill" or "wipe",size=40,encounter=3349}
end
session(16,"Trash",31,40)
session(17,"Trash",12,5)
F.refresh(true)
F.open("Overview")
report("raid")
home("raid")
evening("raid")
menus("raid")

-- Missing and partial data keep their own wording.
Data[15][9].combatSources[1].classFilename="HUNTER"
Data[15][9].combatSources[1].deathRecapID=nil
Recaps[1][2].currentHP=400
Data[15][0].combatSources[3]=nil
BrokenMetric=5
F.refresh(true)
F.open("Overview")
report("partial")
BrokenMetric=nil
F.refresh(true)

-- A member without abilities: every reason, and the step beside it.
F.open("DamageDone")
local given,one=Details[F.current.id],F.current.stats.DamageDone.rows[1]
local kept=one.entries
Details[F.current.id]={}
for _,why in ipairs({
    function() one.tries=1 end, function() one.tries=9 end, function() one.hidden=true end,
    function() one.hidden=nil; MeterOption,F.db.gameMeter="0",false end, function() F.current.expired=true end,
}) do
    one.entries=nil
    why()
    F.draw()
    assert(sections.Ranking.frame.detail.empty.text~="")
    collect("no abilities")
end
one.entries,one.tries,F.current.expired,MeterOption,F.db.gameMeter=kept,nil,nil,"1",nil
Details[F.current.id]=given
F.draw()

-- The glance card: waiting, a wipe, a kill and the healing view.
ui.root:Hide()
local priestess=F.encounters[3341]
start(priestess.name)
advance(120)
finish(priestess.name,0)
advance(1)
local card=ui.glance
assert(card and card.shown)
collect("glance waiting",card)
local record=F.sample().personal
card.personal=record[1] or record
session(18,priestess.name,120,20)
-- The player took three hits that could have been avoided, and fell twice.
Details[18][8].A2.combatSpells[2].totalAmount=7000
Details[18][8].A2.combatSpells[3]={spellID=777,totalAmount=600}
Data[18][9].combatSources[4]={name="Test2",sourceGUID="A2",classFilename="MAGE",isLocalPlayer=true,totalAmount=1,deathRecapID=4,deathTimeSeconds=110}
Recaps[4]=Recaps[2]
advance(3)
assert(card.shown and card.falls.shown and card.mana.shown)
assert(words(card.mine.lines[2][1].value):find("+2 ",1,true) and card.mine.lines[3][1].label.text:find("×2",1,true))
collect("glance wipe",card)
-- The first deaths share nothing, so the cause is the longer sentence. Here it has its largest numbers.
local review=F.current.review
review.common,review.count,review.most=nil,nil,{hit=F.current.stats.Deaths.rows[1].lastHit,hits=18,of=19,half=true}
F.draw(); collect("glance long cause",card)
F.pulls.note(F.current)
for _,tab in ipairs({"Overview","Deaths","evening"}) do F.open(tab); collect("long cause "..tab) end
ui.root:Hide()
start(priestess.name)
session(19,priestess.name,140,20)
advance(140)
finish(priestess.name,1)
advance(3)
assert(card.shown and card.loot.shown)
card.personal=record[1] or record
F.draw(); collect("glance kill",card)
click(card.modes.items[2])
collect("glance healing",card)
BrokenMetric=0
F.refresh(true)
if card.shown then collect("glance partial",card) end
BrokenMetric=nil
F.hideGlance()

-- Select every guide by ID: each role, each loot page and filter, and the search.
F.showDemo()
F.openGuide("",true)
local j=ui.journal
collect("journal")
click(j.zones)
assert(ui.zones.shown)
collect("zones")
F.closeMenu()
j.search.search:SetText("no such boss")
assert(j.none.shown)
collect("no matches")
j.search.search:SetText("")
-- Where the guide has no words of its own the client describes the spell, at any length.
local long=F.encounters[3341].guide
C_Spell.GetSpellDescription=function(id) return id%3>0 and long[1]..(id%3>1 and " "..long[2] or "") or "" end
local visited=0
for _,zone in ipairs(F.guideZones) do
    for _,boss in ipairs(zone.guide) do
        local id=tostring(boss.encounter)
        F.openGuide(id)
        assert(ui.book.boss==boss and ui.tactics.shown,id)
        if boss.alerts then
            for _,item in ipairs(ui.tactics.roles.items) do click(item); collect("guide #"..id) end
            for _,b in ipairs(ui.tactics.mechs) do
                if b.shown then click(b); collect("mechanic #"..id) end
            end
        else collect("guide #"..id) end
        F.browse("loot")
        local loot=ui.loot
        assert(loot.shown and ui.book.boss==boss,id)
        local function pages(tag)
            collect(tag)
            for _=1,40 do
                if not loot.next.shown or not loot.next.enabled then break end
                click(loot.next)
                collect(tag)
            end
            assert(not loot.next.shown or not loot.next.enabled)
        end
        pages("loot #"..id)
        if loot.filter.shown then
            click(loot.filter.items[2]); pages("gear #"..id)
            click(loot.filter.items[3]); pages("other #"..id)
            click(loot.filter.items[1])
        end
        j.search.search:SetText("#"..id)
        collect("search #"..id)
        j.search.search:SetText("")
        visited=visited+1
    end
end
assert(visited==267)
for _,zone in ipairs(F.guideZones) do
    local entry=zone.shelf[#zone.shelf]
    if entry.stock then
        F.openJournal("loot",entry)
        local loot=ui.loot
        assert(loot.shown and ui.book.boss==entry,zone.key)
        repeat
            collect("stock "..zone.key)
            local more=loot.next.shown and loot.next.enabled
            if more then click(loot.next) end
        until not more
    end
end

-- Also measure all acquisition labels and both transient item states, even
-- when a particular language already has a complete local catalog.
local savedLoot,savedItems,savedSources=F.loot,F.items,F.lootSource
F.loot,F.items,F.lootSource={[3341]={}},{},{}
local tags={"token","chest","tribute","event","quest","alliance","horde","hunter","hordeOnly",
    "hunterBook","shard","mount","blueprint","recipe","book","key","other",false}
for i,tag in ipairs(tags) do
    local id=900000+i
    F.loot[3341][i]=id
    F.items[id]={134400,4,[7]=tag}
    if i==#tags then F.items[id][8]=100 end
    if tag=="chest" then F.items[id][8]=72 end
    if F.locale~="enUS" then F.items[id][4]="Untranslated item" end
end
F.openJournal("loot",F.encounters[3341])
collect("loot unavailable")
C_Item={GetItemNameByID=function() end, RequestLoadItemDataByID=function() end}
F.browse("guide")
F.browse("loot")
collect("loot loading")
C_Item=nil
F.loot,F.items,F.lootSource=savedLoot,savedItems,savedSources
F.browse("guide")

-- One mock session per catalog boss. Run each zone independently to stay
-- within the game's 30-session limit. Check the header and the whole list.
F.leaveDemo()
for _,zone in ipairs(F.guideZones) do
    F.resetSessions()
    Sessions,Data,Details={},{},{}
    for id,boss in ipairs(zone.guide) do
        session(id,boss.name,90,5)
        F.results[id]={encounter=boss.encounter,result=id%2==0 and "kill" or "wipe"}
    end
    F.refresh(true)
    F.open("home")
    collect("home "..zone.key)
    F.showFights(zone)
    collect("fights "..zone.key)
    wheel(F.pages.evening.frame.list,20)
    collect("fights "..zone.key)
    F.open("Overview")
    for index=1,#F.history do
        F.select(index)
        collect("report "..zone.key)
    end
end

-- A pull without numbers, a trash segment of the same length and an unavailable meter.
F.resetSessions()
Sessions,Data,Details={},{},{}
local function pull(view,id)
    ui.root:Hide()
    start(wild.name)
    advance(95)
    if id then session(id,"Trash",95,5); Data[id]={} end
    finish(wild.name,0)
    advance(9)
    assert(card.shown and card.box.shown and not F.current.stats,view)
    collect("glance "..view,card)
    open(view)
end
pull("no segment")
pull("similar segment",41)
assert(not sections.Start.frame.segment.shown and not F.cache[41])
Available=false
pull("no meter after a pull")
assert(sections.Start.frame.note.text=="Unavailable")
MeterOption,F.db.gameMeter="0",false
F.open("home"); collect("home fight without a meter")
F.open("evening"); assert(F.pages.evening.frame.demo.shown); collect("fights without a meter")
MeterOption,F.db.gameMeter="1",nil
Available=true

-- My mana in a pull whose bar the client shows, then everything one record can hold at once.
ui.root:Hide()
manaPull(priestess.name)
session(42,priestess.name,178,20)
finish(priestess.name,0)
advance(3)
F.hideGlance()
F.personalMana.openReport("me")
local record=mana.mine.fight
assert(mana.mine.live.shown and record==F.personalMana.latest)
collect("mana bar")
local function span(from,length) return {from=from,length=length} end
record.deaths={64,171}
record.gaps={{why="twin",at=121}}
record.rows={
    {id=17531,count=2,times={28,150},low=2700,high=4500,net=3420,matched=2,capped=1,charge=300},
    {id=450554,count=14,times={9,21,32,44,55,67,78,90,101,113,124,136,147,159},low=2800,high=2800,net=2400,matched=13,missed={{at=21,why="cast"}}},
    {id=27869,count=1,times={29},low=900,high=1500,net=1310,matched=1,inferred=1,inferredNet=true},
    {id=20353,count=2,times={3,4},low=118,high=118,matched=0,missed={{at=3,why="gain"},{at=4,why="gain"}}},
    {id=10058,count=1,times={80},low=1000,high=1200,matched=0,missed={{at=80,why="none"}}},
    {id=16666,count=1,times={99},low=900,high=1500,matched=0,missed={{at=99,why="cast"}}},
    {id=31818,count=3,times={12,60,110}},
    {id=29166,count=2,seconds=26,expected=true,guess=true,spans={span(44,6),span(101,20)}},
    {id=16191,count=1,seconds=12,spans={span(48,12)},during=1180,duringOther=70},
    {id=23684,count=0},
    {id=12051,count=1,seconds=8,spans={span(118,8)},during=472,duringOther=272}}
F.draw(); collect("mana bar full")
wheel(mana.mine.sheet,20); collect("mana bar full")
record.gaps={{why="max",at=52},{why="max",at=60},{why="max",at=70},{why="max",at=80},{why="max",at=90}}
F.draw(); collect("mana bar gap")
record.gaps={{why="full",at=52}}
F.draw(); collect("mana bar gap")
record.gaps={{why="full",at=52},{why="twin",at=50}}
F.draw(); collect("mana bar gaps")
record.rise,record.other=record.rise*8,record.other*8
for _,row in ipairs(record.rows) do if row.net then row.net=row.net*8 end end
F.draw(); collect("mana bar large figures")
record.level=nil
F.draw(); collect("no mana bar full")
record.hidden=true
wheel(mana.mine.sheet,20); collect("no mana bar full")
record.rows={}
F.draw(); collect("no mana bar empty")
-- Without a fight in the header the record names itself.
F.current=nil
record.gaps={{why="max",at=52}}
F.draw(); collect("mana without a header")
F.personalMana.latest=nil
F.draw(); collect("no mana record")
table.remove(F.personalMana.fights,1)
F.select(1); collect("no mana record")
Combat=true; F.current.dirty=true
F.draw(); collect("mana in combat")
click(mana.modes.items[2]); collect("team in combat")
Combat=false
function UnitClassBase() return "WARRIOR" end
F.personalMana.openReport("me"); collect("no mana class")
assert(Violations==0)
return samples,issues
"""


def words(addon):
    """Every text of the hand-written files, as the client shows it. Names of the game are not the
    addon's words: the sample fight has nothing else, and in a table the ID of the spell is before them."""
    pair = re.compile(r'(?<!\]=)\bT\(\s*("(?:[^"\\]|\\.)*")\s*,\s*("(?:[^"\\]|\\.)*")\s*\)')
    found = set()
    for folder in (ADDON, *(folder for folder, _ in SUB_ADDONS.values())):
        for file in folder.glob('*.lua'):
            body = file.read_text(encoding='utf-8')
            if file.name != 'Sample.lua' and not body.startswith('-- Generated'):
                found.update(addon.T(*map(json.loads, texts)) for texts in pair.findall(body))
    return found


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('locales', nargs='*', help='WoW client locales (default: all)')
    args = parser.parse_args()
    for code in args.locales or LANGUAGES:
        if code not in LANGUAGES:
            parser.error(f'Unknown client locale: {code}')
        lua = launch(locale=code)
        addon = lua.globals().F
        assert addon.locale == code, code
        own = dict.fromkeys(words(addon), True)
        rows, layout = [], []
        def measure(lua, script, name):
            lua.globals().Words = lua.table_from(own)
            samples, issues = lua.execute(script, name=name)
            rows.extend([samples[i][j] for j in range(1, 9)] for i in range(1, len(samples) + 1))
            layout.extend([issues[i][j] for j in range(1, 4)] for i in range(1, len(issues) + 1))
        measure(lua, SCENARIOS, '@measure-' + code)
        for scene, action in FRESH.items():
            # The quick card stands on its own. The window has not been opened then.
            root = ',ui.glance' if scene.endswith('card') else ''
            measure(launch(locale=code), f'{COLLECT}{MAGE}{action}\ncollect("{scene}"{root})\nreturn samples,issues', '@' + scene)
        print(json.dumps({'locale': code, 'rows': rows, 'layout': layout},
                         separators=(',', ':')))


if __name__ == '__main__':
    main()
