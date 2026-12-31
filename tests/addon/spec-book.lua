-- The boss journal: what a click on a mechanic shows, the role it opens with, the mark on the
-- drops of one's own gear list, and the one line above the percentages.

-- CASE The loot page writes one line for its percentages and nothing where a boss has none
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
local ui=F.ui
local with,without=0,0
for _,zone in ipairs(F.guideZones) do
    for _,boss in ipairs(zone.shelf or {}) do
        F.openJournal("loot",boss)
        local p=ui.loot
        local figures=false
        for _,row in ipairs(p.rows) do figures=figures or row.shown and row.rate.text~="" end
        -- What no boss drops has no figures at all. Elsewhere one figure can stand on the next page.
        for id in pairs(F.odds[boss.encounter] or {}) do
            if type(id)=="number" and F.odds[boss.encounter][id] then figures=true end
        end
        assert(p.method.text==(figures and "每次击杀的估算掉率" or ""),boss.name..": "..p.method.text)
        if figures then with=with+1 else without=without+1 end
    end
end
assert(with>200 and without>20,with.." "..without)
-- The size of the samples stays outside the addon.
for id,odds in pairs(F.odds) do
    for _,key in ipairs({"rolls","opened","uncertain"}) do assert(odds[key]==nil,id..": "..key) end
end

-- CASE A crown marks the drops of one's own gear list and the tokens exchanged for it
local spent,asked,config={2,41,8},0,7
function UnitClass() asked=asked+1;assert(not Combat);return "战士","WARRIOR" end
-- This client has one specialization per class. Its three trees are groups of one trait tree.
C_SpecializationInfo={GetSpecializationInfo=function(i) assert(not Combat);if i==1 then return 1491,"Warrior",nil,nil,"DAMAGER",1,0 end;return 0 end}
C_ClassTalents={GetActiveConfigID=function() assert(not Combat);return config end}
C_Traits={
    GetConfigInfo=function(id) assert(id==7);return {ID=7,treeIDs={1117}} end,
    GetGroupDisplayInfoByTreeID=function(tree)
        assert(tree==1117)
        return {{groupID=11650,orderIndex=1,displayName="武器"},{groupID=11657,orderIndex=2,displayName="狂怒"},{groupID=11670,orderIndex=3,displayName="防护"}}
    end,
    -- The client answers in an order of its own and leaves out what has no points.
    GetGroupCurrencyInfo=function(id,groups)
        assert(id==7 and #groups==3)
        local out={}
        for _,at in ipairs({3,1,2}) do
            if spent[at]>0 then out[#out+1]={traitNodeGroupID=groups[at],currencyInfos={{spent=spent[at],quantity=0}}} end
        end
        return out
    end,
}
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
local ui=F.ui
assert(F.player.class()=="WARRIOR" and F.player.tree()==2 and table.concat(F.player.points(),"/")=="2/41/8")
local function crowned(boss)
    F.openJournal("loot",F.encounters[boss])
    local p,ids=ui.loot,{}
    for page=1,3 do
        for _,row in ipairs(p.rows) do
            if row.shown and row.crown.shown then ids[#ids+1]=row.itemID end
        end
        if not p.next.enabled then break end
        click(p.next)
    end
    table.sort(ids)
    return table.concat(ids," ")
end
-- What the list says, straight from the table of the gear page.
local function due(boss,list)
    local ids={}
    for _,id in ipairs(F.loot[boss]) do
        for _,n in ipairs(F.gearDrops[id] or {}) do if n==list then ids[#ids+1]=id end end
    end
    table.sort(ids)
    return table.concat(ids," ")
end
local function listed(class,tab,role)
    for i,l in ipairs(F.gearLists) do if l.class==class and l.tab==tab and (not role or l.role==role) then return i end end
end
local fury,prot=listed("WARRIOR",2),listed("WARRIOR",3)
-- 279042 is the token for the boots of two of the three trees, 269027 starts the quest for a sword.
assert(crowned(3490)==due(3490,fury) and crowned(3490):find("269027"),crowned(3490))
assert(crowned(3343)==due(3343,fury) and crowned(3343):find("279042") and not crowned(3343):find("279040"))
-- The crown stands alone. No word and no tooltip goes with it.
F.openJournal("loot",F.encounters[3343])
for _,row in ipairs(ui.loot.rows) do
    if row.shown and row.crown.shown then
        assert(row.crown.children==nil or #row.crown.children==0)
        assert(not (row.tip..(row.origin or "")..row.detail.text):lower():find("bis") and not row.tip:find("毕业"))
    end
end
-- Another tree, another list. In a fight nothing is asked and the last answer holds.
spent={0,5,46}
assert(crowned(3343)==due(3343,prot) and not crowned(3343):find("279042"))
assert(crowned(3485):find("279036") and F.player.tree()==3)
Combat=true;fire("PLAYER_REGEN_DISABLED")
local before=asked
spent={51,0,0}
assert(crowned(3485)==due(3485,prot) and asked==before)
Combat=false;fire("PLAYER_REGEN_ENABLED");advance(1)
assert(crowned(3485)==due(3485,listed("WARRIOR",1)))
-- /fl lab shows what the client answered, for one look in the real game.
local function lab() for _,r in ipairs(F.lab.rows) do if r.order==400 then return r.fn() end end end
local text,tone=lab();assert(text==table.concat(spent," / ").." · 第 1 系 · 读自天赋树" and tone=="green",text)
local groups=C_Traits;C_Traits=nil;text,tone=lab();assert(text=="读不到" and tone=="red");C_Traits=groups
Combat=true;assert(lab()=="战斗中不读");Combat=false
-- Without a point, a class or a readable tree there is no list and no crown.
spent={0,0,0};assert(F.player.tree()==nil and crowned(3343)=="")
spent={2,41,8};assert(crowned(3343)~="")
-- Hiding the gear page takes the crowns away.
F.db.best=false;F.draw();assert(crowned(3343)=="")
F.db.best=true;assert(crowned(3343)~="")

-- CASE Without the gear addon the loot page works and carries no crown
DisabledAddOns.ForeverLens_BiS=true
function UnitClass() return "战士","WARRIOR" end
C_SpecializationInfo={GetSpecializationInfo=function(i) return 1000+i,nil,nil,nil,nil,nil,({0,46,5})[i] end}
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
F.openJournal("loot",F.encounters[3346])
assert(F.player.own(F.gearLists) and F.ui.loot.rows[1].shown)
for _,row in ipairs(F.ui.loot.rows) do assert(not row.crown.shown) end

-- CASE Cat and bear share a tree, so the role decides whose drops carry the crown
local role="NONE"
function UnitGroupRolesAssigned() return role end
function UnitClass() return "德鲁伊","DRUID" end
-- A client that has three specializations counts the points there.
C_SpecializationInfo={GetSpecializationInfo=function(i) return 1000+i,nil,nil,nil,nil,nil,({0,46,5})[i] end}
assert(C_AddOns.LoadAddOn("ForeverLens_Journal"))
setup()
local lists=F.gearLists
local function own() return lists[F.player.own(lists)] end
assert(own().class=="DRUID" and own().tab==2 and own().role==2)
role="TANK";assert(own().role==1)
role="HEALER";assert(own().role==2)
role="NONE";F.db.role=1;assert(own().role==1)
role="DAMAGER";assert(own().role==2)
-- The gear page opens with the same list.
role="TANK"
F.showBest("best")
assert(F.ui.best.specs[3].line.shown and not F.ui.best.specs[2].line.shown and F.ui.best.class.caption.text=="德鲁伊")

-- CASE A click on a mechanic opens its note in the box of the role and leaves the list where it is
setup()
local ui=F.ui
F.openGuide("3341")
local p=ui.tactics
local objects,opened=#UIObjects,0
local function places()
    local out={p.card.h,p.mechTitle.y}
    for _,b in ipairs(p.mechs) do if b.shown then out[#out+1]=b.x..","..b.y..","..b.w..","..b.h end end
    return table.concat(out," ")
end
local function role(boss)
    assert(not p.what.shown and not p.how.shown and p.roles.items[ui.role].bg.shown)
    assert(p.lines[ui.role].body.shown and p.lines[ui.role].body.text==boss.guide[ui.role] and ui.mech==nil)
    for _,b in ipairs(p.mechs) do assert(not b.shown or not b.side.shown) end
end
for _,zone in ipairs(F.raids) do
    for _,boss in ipairs(zone.bosses) do
        F.openJournal("guide",boss)
        role(boss)
        local before,brief=places(),p.brief
        for i,m in ipairs(boss.mechanics) do
            local b=p.mechs[i]
            local tip=b.tip
            click(b)
            opened=opened+1
            -- Both sentences stand in the box, one below the other and nothing beside them.
            assert(p.what.shown and p.how.shown and p.what.text==m.what and p.how.text==m.how,m.name)
            assert(p.what.wrap and p.how.wrap and p.what.y+p.what.h<=p.how.y and p.how.y+p.how.h<=p.card.h,m.name)
            for _,line in ipairs(p.lines) do assert(not line.body.shown and not line.role.shown) end
            for _,item in ipairs(p.roles.items) do assert(not item.bg.shown) end
            -- One cell is marked, no other moves away under the cursor, and the tooltip stays.
            for n,cell in ipairs(p.mechs) do assert(not cell.shown or cell.side.shown==(n==i)) end
            assert(places()==before and b.tip==tip and tip:find(m.what,1,true),m.name)
            -- The chat gets what the box says: what to do.
            assert(p.brief:find("["..boss.name.."] ",1,true)==1 and p.brief:find(m.name.." · "..m.how:sub(1,12),1,true),p.brief)
            assert(#p.brief<=245 and p.send.tip:find(p.brief,1,true) and p.copy.tip==p.brief)
        end
        -- The same cell again, or a role, leads back.
        click(p.mechs[#boss.mechanics])
        role(boss)
        assert(p.brief==brief and places()==before)
        click(p.mechs[1])
        click(p.roles.items[ui.role])
        role(boss)
    end
end
assert(opened>=150 and #UIObjects==objects)
-- Another boss, another page or a closed window begins with the role.
local boss=F.encounters[3341]
F.openJournal("guide",boss);click(p.mechs[2])
F.openJournal("guide",F.encounters[3342]);role(F.encounters[3342])
F.openJournal("guide",boss);role(boss);click(p.mechs[2])
F.browse("loot");F.browse("guide");role(boss);click(p.mechs[2])
F.ui.root:Hide();F.openGuide("3341");role(boss)
-- A long text on one page takes no row from the others, and where it leaves no room for a row the list
-- waits for the next page instead of hanging out of the window.
local prep,start=boss.prep,boss.start
local function inside()
    local rows=0
    for _,b in ipairs(p.mechs) do if b.shown then rows=rows+1;assert(b.y+b.h<=p.h) end end
    assert(p.card.y+p.card.h<=p.h and p.mechTitle.shown==(rows>0) and p.thumb.bar.shown==p.mechRange.shown)
    return rows
end
for _,way in ipairs({"prep","start"}) do
    boss.prep=way=="prep" and string.rep("全团先在门口集合，再分好两组。",30) or "两组。"
    boss.start=way=="start" and {string.rep("先点门口的石碑，再等三十秒。",30)} or nil
    F.openJournal("guide",F.encounters[3342]);F.openJournal("guide",boss)
    assert(inside()==#boss.mechanics,way)
    click(p.roles.items[5]);assert(ui.role==5 and inside()==0,way)
    click(p.roles.items[1]);assert(inside()==#boss.mechanics,way)
    click(p.mechs[1]);assert(p.how.shown and inside()==#boss.mechanics,way)
end
boss.prep,boss.start=prep,start
-- A dungeon guide shows its three roles at once. Should one list mechanics, the note replaces them.
local small=F.encounters[3311]
assert(not small.alerts and not small.mechanics)
small.mechanics={{spell=11,tags="interrupt",who="all",name="甲",what="读条 2 秒。",how="打断。"},{spell=12,tags="move",who="tank",name="乙",what="砸地。",how="走开。"}}
F.openGuide("3311")
local before=places()
for i=1,3 do assert(p.lines[i].body.shown and p.lines[i].role.shown) end
click(p.mechs[2])
assert(p.what.text=="砸地。" and p.how.text=="走开。" and p.mechs[2].side.shown and not p.roles.shown and places()==before)
for i=1,3 do assert(not p.lines[i].body.shown and not p.lines[i].role.shown) end
click(p.mechs[2])
for i=1,3 do assert(p.lines[i].body.shown and p.lines[i].role.shown) end
assert(not p.what.shown and places()==before)

-- CASE In another language a click shows what the game itself says about the spell
local texts,asked={},0
C_Spell.GetSpellDescription=function(id) asked=asked+1;return texts[id] or "" end
setup()
F.zh,F.locale=false,"deDE"
local ui,boss=F.ui,F.encounters[3341]
local first,second=nil,nil
F.openGuide("3341")
local p=ui.tactics
first,second=boss.mechanics[1],boss.mechanics[2]
assert(asked==0)
click(p.mechs[1])
-- The text is not there yet. The tags say what to do.
local function tags(m) return table.concat(m.labels," · ") end
assert(#first.labels>=2 and p.how.text==tags(first) and p.what.text=="" and p.how.y==8)
texts[first.spell]="|cffffffffArkanschaden|r alle 1 Sek.\r\n\r\nWird aufgehoben. "
fire("SPELL_TEXT_UPDATE",99);advance(.1)
assert(p.what.text=="")
fire("SPELL_TEXT_UPDATE",first.spell);advance(.1)
assert(p.what.text=="Arkanschaden alle 1 Sek. Wird aufgehoben." and p.what.shown and p.how.text==tags(first) and p.how.y>=p.what.y+p.what.h)
-- One answer is enough. A client that repeats itself does not redraw the page again and again.
local before=asked
fire("SPELL_TEXT_UPDATE",first.spell);advance(.1)
assert(asked==before and p.brief:find("Spell "..first.spell.." · "..tags(first),1,true))
-- A spell without a description is asked for again with each kind of answer, and then no more. The
-- answer can also come while the question is asked.
local wanted=0
C_Spell.RequestLoadSpellData=function(id) wanted=wanted+1;assert(id==second.spell);fire("SPELL_DATA_LOAD_RESULT",id,true) end
click(p.mechs[2]);advance(.1)
assert(wanted==1 and p.what.text=="" and p.how.text==tags(second))
fire("SPELL_TEXT_UPDATE",second.spell);advance(.1)
before=asked
for _=1,3 do fire("SPELL_TEXT_UPDATE",second.spell);fire("SPELL_DATA_LOAD_RESULT",second.spell,true);advance(.1) end
assert(asked==before)
C_Spell.RequestLoadSpellData=nil
-- A secret or missing answer leaves the tags alone.
C_Spell.GetSpellDescription=function() return SECRET end
click(p.mechs[1]);assert(p.what.text=="" and p.how.text==tags(first))
click(p.mechs[2]);assert(p.what.text=="" and p.how.text==tags(second))
C_Spell.GetSpellDescription=nil
click(p.mechs[1]);assert(p.what.text=="" and p.how.text==tags(first))
-- A long description takes rows from the list, but not the one that was clicked.
local eight=F.encounters[3349]
local list=eight.mechanics
local two=string.rep("Kurz. ",20)
eight.alerts,eight.guide,eight.brief={two,two,two,two},{"Kurz.","Kurz.","Kurz."},"Kurz."
C_Spell.GetSpellDescription=function() return string.rep("Der Boss fügt allen Zielen Schaden zu. ",24) end
F.openGuide("3349")
assert(#list==8 and p.mechs[8].shown)
click(p.mechs[8])
assert(p.over>0 and p.thumb.bar.shown)
local seen
for _,b in ipairs(p.mechs) do if b.shown and b.side.shown then seen=b end end
assert(seen and seen.mech==list[8] and seen.y+seen.h<=p.h and p.how.y+p.how.h<=p.card.h)
-- The wheel still reaches every row.
for _=1,4 do wheel(p,1) end
assert(ui.mechOffset==0 and p.what.shown and p.mechs[1].mech==list[1])
click(p.roles.items[2])
assert(p.over==0 and p.mechs[8].shown and not p.what.shown)

-- CASE The guide opens with the assigned role, then the last choice, then the role of the talents
local role,spent="NONE",{0,0,0}
function UnitGroupRolesAssigned() return role end
function UnitClass() return "牧师","PRIEST" end
C_SpecializationInfo={GetSpecializationInfo=function(i) return 1000+i,nil,nil,nil,nil,nil,spent[i] end}
setup()
local ui=F.ui
local function open(id)
    if ui.root then ui.root:Hide() end
    F.openGuide(id or "3341")
    assert(ui.tactics.roles.items[ui.role].bg.shown)
    return ui.role
end
-- Nothing is known: damage. Then the points speak, for all three trees of a priest.
assert(open()==2 and F.db.role==nil)
spent={20,31,0};assert(open()==3)
spent={0,5,46};assert(open()==2)
spent={31,20,0};assert(open()==3)
-- What was looked at last comes before them and is remembered by this character.
click(ui.tactics.roles.items[1])
assert(F.db.role==1 and open("3342")==1 and ForeverLensDB.role==1)
-- The two pages for everyone are not a role.
click(ui.tactics.roles.items[4]);assert(ui.role==4 and F.db.role==1 and open()==1)
click(ui.tactics.roles.items[5]);assert(ui.role==5 and F.db.role==1 and open()==1)
-- The group comes first. A look at another role holds until the guide is opened again.
role="HEALER";assert(open()==3 and F.db.role==1)
click(ui.tactics.roles.items[2])
F.openGuide("3342");assert(ui.role==2 and F.db.role==2)
assert(open()==3)
role="NONE";assert(open()==2)
-- A role that arrives while the guide is open is taken over, unless one was chosen by hand.
role="TANK";F.draw();assert(ui.role==1)
role="NONE";open();click(ui.tactics.roles.items[3]);role="TANK";F.draw();assert(ui.role==3)

-- CASE Data that belongs to another page is named there and taken to the right one
local samples={
    FLE1="FLE1,模拟首领,00:00:45,31,0;E,守卫 #2,70001,1,5400,500,780;N,2,2;P,1482,Hero,500,0;P,1485,Friend,0,780;S,75,自动射击,500,0;S,99009,猛击,0,780;END",
    FLM1="FLM1,Boss,21:05:06,54,0,1;P,Healer,1487,1;S,17531,Potion,1610,190,1;END",
    FLW1=spiritExample(),
}
setup()
local ui=F.ui
local run=SlashCmdList.FOREVERLENS
-- The way to each page, its own state, and what it says about its data.
local pages={
    FLE1={open=function() run("enemies import");return F.pages.enemyImport.frame end, view="enemyImport", own="导入明细",
        what="这是敌人明细", button="打开敌人明细", got=function(v) return v.data and v.data.target=="守卫 #2" end},
    FLM1={open=function() run("mana team");return F.pages.mana.frame.team end, view="mana", own="导入回蓝",
        what="这是回蓝数据", button="打开团队回蓝", got=function(v) return v.imported and v.total==1610 end},
    FLW1={open=function() run("spirits");return F.pages.spirits.frame end, view="spirits", own="导入明细",
        what="这是荒野之灵明细", button="打开荒野之灵", got=function(v) return v.data and #v.data.rows==8 end},
}
local function says(v) return v.prompt or v.box.caption end
local function tidy(v)
    assert(v.load.caption.w<=v.load.w and v.load.x>=v.box.x+v.box.w and v.box.x>=0 and v.load.x+v.load.w<=F.kit.width)
    assert(says(v).w<=v.box.w and v.input.w<=v.box.w)
end
local led=0
for from,here in pairs(pages) do
    for kind,there in pairs(pages) do
        local v=here.open()
        assert(v.load.caption.text==here.own and v.input:GetText()=="")
        tidy(v)
        v.input:SetText("\n "..samples[kind])
        tidy(v)
        if kind==from then
            assert(v.load.caption.text==here.own and says(v).text~=there.what)
            click(v.load)
            assert(ui.view==here.view and here.got(v))
        else
            -- It says what this is and where it goes. The text itself, with its names, is not shown.
            assert(says(v).shown and says(v).text==there.what and v.load.caption.text==there.button and v.input.alpha==0)
            if led%2==0 then click(v.load) else v.input.scripts.OnEnterPressed(v.input) end
            led=led+1
            local w=there.open==pages.FLM1.open and F.pages.mana.frame.team or F.pages[there.view].frame
            assert(ui.view==there.view and there.got(w),from.." to "..kind)
            assert(w.input:GetText()=="" and not w.bad and not w.error and w.load.caption.text==there.own and v.input:GetText()=="")
            -- The first page has its own words again and nothing was put into it.
            v=here.open()
            assert(v.load.caption.text==here.own and says(v).text~=there.what)
        end
    end
end
assert(led==6)
-- Something else in the box, Escape, another page and a fight take the message away.
local v=pages.FLE1.open()
local function paste() v.input:SetText(samples.FLW1);assert(says(v).text=="这是荒野之灵明细") end
paste();v.input:SetText("hello");assert(v.load.caption.text=="导入明细" and says(v).text=="已粘贴，按回车导入")
click(v.load);assert(v.bad and says(v).text=="这不是敌人明细。请在桌面端点「复制到插件」。")
-- The client may tell of the emptied box only later. The message stays until something new is pasted.
v.input.scripts.OnTextChanged(v.input);assert(v.bad and says(v).text=="这不是敌人明细。请在桌面端点「复制到插件」。")
-- Only the right thing with a piece missing is incomplete. A link, a line from the chat, the talents of
-- somebody or data of a later version is something else, in either box.
for kind,what in pairs({FLE1="敌人明细",FLW1="荒野之灵明细"}) do
    local v=pages[kind].open()
    for _,text in ipairs({"https://example.org/a,b","[21:05] FLE1,FLW1","CIEAAAAAAAAA,x",kind:sub(1,3).."2"..samples[kind]:sub(5),",",kind}) do
        v.input:SetText(text);tidy(v);click(v.load);tidy(v)
        assert(v.bad and v.input:GetText()=="" and says(v).text=="这不是"..what.."。请在桌面端点「复制到插件」。",kind.." "..text)
    end
    for _,text in ipairs({samples[kind]:sub(1,-5),"\n "..samples[kind]:sub(1,40),kind..",x"}) do
        v.input:SetText(text);click(v.load);assert(says(v).text=="粘贴内容不完整，请回桌面端重新复制。",kind.." "..text)
    end
    v.input:SetText(samples[kind]);click(v.load);assert(not v.bad and pages[kind].got(v))
end
v=pages.FLE1.open()
paste();v.input.scripts.OnEscapePressed(v.input);assert(v.load.caption.text=="导入明细" and v.input:GetText()=="")
paste();F.open("settings");assert(v.input:GetText()=="");v=pages.FLE1.open()
assert(says(v).text=="在此粘贴敌人明细")
paste();Combat=true;F.draw();assert(v.input:GetText()=="" and not v.load.shown and not v.box.shown)
Combat=false;F.draw();assert(v.load.shown and v.load.caption.text=="导入明细")
-- What is broken as well gets the message of its own page.
v.input:SetText(samples.FLW1:sub(1,-5));click(v.load)
local w=F.pages.spirits.frame
assert(ui.view=="spirits" and w.bad and says(w).text=="粘贴内容不完整，请回桌面端重新复制。")
v=pages.FLE1.open();v.input:SetText(samples.FLM1:sub(1,-5));click(v.load)
local team=F.pages.mana.frame.team
assert(ui.view=="mana" and team.error=="cut" and team.imported)
-- Neither the message nor the button gives names away while they are hidden.
F.db.hideNames=true
for kind,other in pairs({FLE1="FLM1",FLM1="FLW1",FLW1="FLE1"}) do
    local v=pages[kind].open()
    v.input:SetText(samples[other])
    assert(v.input.alpha==0 and says(v).text==pages[other].what)
end
F.db.hideNames=nil
-- The sample report has a team of its own. Mana data ends the sample instead of vanishing in it.
F.showDemo()
v=pages.FLE1.open();v.input:SetText(samples.FLM1);click(v.load)
assert(not F.demo and ui.view=="mana" and team.imported and team.data==team.imported and team.total==1610)

-- CASE The Wild Spirits page shows its rows and one legend, and nothing beside the paste box before there are any
setup()
SlashCmdList.FOREVERLENS("spirits")
local v=F.pages.spirits.frame
local K=F.kit
local function read()
    local list={}
    for _,o in ipairs(UIObjects) do
        local at=o
        while at and at.shown and at~=v do at=at.parent end
        if at==v and o.kind=="text" and o.text and o.text~="" then list[#list+1]=o.text end
    end
    return table.concat(list,"\n")
end
-- One card in the middle: what to do, and the box below it.
assert(v.intro.shown and not v.right.shown and v.left.x+v.left.w/2==K.width/2 and v.box.shown)
assert(read():find("复制到插件",1,true))
v.input:SetText(spiritExample());click(v.load)
assert(v.left.x==0 and v.right.shown and v.right.x>=v.left.x+v.left.w and #v.left.rows==10)
assert(v.left.note.text=="8 次引爆  ·  3 次多人受伤  ·  * 只记录到凝视施法")
for _,words in ipairs({"责任","单独追踪","匿名编号","左侧","桌面端"}) do assert(not read():find(words,1,true),words) end
-- The rows end inside their card, and the card above the paste box.
local last=v.left.rows[10]
assert(last.y+last.h<=v.left.h and v.left.y+v.left.h<=v.box.y and v.left.y>=v.tabs.y+v.tabs.h)
-- Without such a row there is nothing to explain.
v.input:SetText((spiritExample():gsub("B,21,150700,2,0,1,0","B,21,150700,2,1,1,0")));click(v.load)
assert(v.data and v.left.note.text=="8 次引爆  ·  3 次多人受伤")
click(v.tabs.items[1])
assert(v.right.shown and v.left.x==0 and v.intro.shown and not read():find("游戏统计",1,true))
