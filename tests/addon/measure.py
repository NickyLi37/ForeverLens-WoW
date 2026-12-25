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
from run import LANGUAGES, launch

# Collect inside Lua rather than round-tripping a full frame tree through lupa for
# every boss. Keep the view name and the first occurrence of each layout/text pair.
SCENARIOS = """
Zone,InstanceID="raid",2981
setup()
F.showDemo()
local ui,sections=F.ui,F.sections
local seen,samples,flagged,issues={},{},{},{}
local function issue(view,kind,text)
    local key=kind.."#"..text
    if flagged[key] then return end
    flagged[key]=true
    issues[#issues+1]={view,kind,text}
end
-- A box for a name from the game may cut it. The words of the addon in that box have to fit.
local own={}
for _,word in ipairs({F.T("待核实","Unconfirmed"),F.T("物品名称暂不可用","Item name unavailable"),
    F.T("正在读取物品名称…","Loading item name…")}) do own[word]=true end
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
                if (not t.elide or own[t.text]) and not seen[key] then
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
            wheel(sections.Overview.frame,20)
            collect(tag.." overview end")
        elseif key=="Actions" then
            local v=sections.Actions.frame
            for _,name in ipairs({"Interrupts","Dispels"}) do
                for _,row in ipairs(v[name].rows) do
                    if row.shown and row.row and not row.spell then click(row) end
                end
            end
            collect(tag.." actions unfolded")
            wheel(v.Interrupts.zone,20)
            wheel(v.Dispels.zone,20)
            collect(tag.." actions end")
        elseif key=="Deaths" then
            local v=sections.Deaths.frame
            for _,row in ipairs(v.rows) do
                if row.shown then click(row); collect(tag.." death") end
            end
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
    F.closeMenu()
    F.draw()
end
local function picker(tag)
    F.open("home")
    local box=ui.picker
    assert(box.shown and ui.menu=="picker")
    collect(tag.." picker")
    for i=2,3 do click(box.filter.items[i]); collect(tag.." picker filter") end
    click(box.filter.items[1])
    for _,b in ipairs(box.rows) do
        if b.shown and b.fold then click(b); break end
    end
    collect(tag.." picker unfolded")
    wheel(box,20)
    collect(tag.." picker end")
    F.closeMenu()
    F.draw()
end

F.showBest(false)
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
open("mana")
for _,row in ipairs(F.pages.mana.frame.board.rows) do
    if row.shown then click(row); collect("mana member") end
end
local mana=F.pages.mana.frame
click(mana.modes.items[1]); collect("personal mana")
click(mana.mine.fights[2]); collect("personal mana older pull")
click(mana.mine.fights[3]); collect("personal mana public net")
mana.mine.selected.rows[1].charge=350
F.draw(); collect("personal mana cost adjustment")
mana.mine.selected.rows={}
F.draw(); collect("personal mana empty")
click(mana.modes.items[2]); collect("team import")
F.open("Overview")
menus("demo")
picker("demo")
open("lab")
F.open("Overview")

-- First use, logging states, combat and an unavailable meter.
F.leaveDemo()
open("mana")
click(mana.modes.items[1]); collect("personal mana first use")
click(mana.modes.items[2]); collect("team first use")
open("empty")
menus("empty")
picker("empty")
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
picker("raid")
menus("raid")

-- Missing and partial data keep their own wording.
Data[17][9].combatSources[1].classFilename="HUNTER"
Data[17][9].combatSources[1].deathRecapID=nil
Recaps[1][2].currentHP=400
Data[17][0].combatSources[3]=nil
BrokenMetric=5
F.refresh(true)
F.open("Overview")
report("partial")
BrokenMetric=nil
F.refresh(true)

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
card.personal={}
F.draw(); collect("glance with personal mana",card)
session(18,priestess.name,120,20)
advance(3)
assert(card.shown and card.rows[1].shown)
collect("glance wipe",card)
click(card.modes.items[2])
collect("glance healing",card)
start(priestess.name)
session(19,priestess.name,140,20)
advance(140)
finish(priestess.name,1)
advance(3)
assert(card.shown and card.loot.shown)
collect("glance kill",card)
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
local visited=0
for _,zone in ipairs(F.guideZones) do
    for _,boss in ipairs(zone.guide) do
        local id=tostring(boss.encounter)
        F.openGuide(id)
        assert(ui.book.boss==boss and ui.tactics.shown,id)
        if boss.alerts then
            for i=1,3 do click(ui.tactics.roles.items[i]); collect("guide #"..id) end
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
    collect("fights "..zone.key)
    wheel(ui.picker,20)
    collect("fights "..zone.key)
    F.closeMenu()
    for index=1,#F.history do
        F.select(index)
        collect("report "..zone.key)
    end
end

-- A pull without numbers says why, on the card and on the page: no segment, one
-- that may be the pull, and a meter that cannot be read.
F.resetSessions()
Sessions,Data,Details={},{},{}
local function pull(view,id)
    ui.root:Hide()
    start(wild.name)
    advance(95)
    if id then session(id,"Trash",95,5); Data[id]={} end
    finish(wild.name,0)
    advance(9)
    assert(card.shown and card.headline.text~="" and not F.current.stats,view)
    collect("glance "..view,card)
    open(view)
end
pull("no segment")
pull("similar segment",41)
assert(sections.Start.frame.segment.shown)
Available=false
pull("no meter after a pull")
assert(sections.Start.frame.note.text=="Unavailable")
Available=true
assert(Violations==0)
return samples,issues
"""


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
        samples, issues = lua.execute(SCENARIOS, name='@measure-' + code)
        rows = [[samples[i][j] for j in range(1, 9)] for i in range(1, len(samples) + 1)]
        layout = [[issues[i][j] for j in range(1, 4)] for i in range(1, len(issues) + 1)]
        print(json.dumps({'locale': code, 'rows': rows, 'layout': layout},
                         separators=(',', ':')))


if __name__ == '__main__':
    main()
