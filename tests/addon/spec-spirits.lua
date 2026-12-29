-- CASE Wild King detonations preserve the last target, actual damage, misses and missing evidence separately
setup()
local d=assert(F.parseSpirits(" \t"..spiritExample().."\r\n"))
assert(d.count==34 and d.duration==238 and d.clock=="20:16:38" and #d.rows==8 and d.multi==3)
local b=d.rows[2]
assert(b.id==6 and b.target.name=="云岫" and b.applied and b.time==56.2)
assert(#b.hits==4 and b.damage==7459 and b.hits[2].player.name=="晚风" and b.hits[2].lethal)
assert(not d.rows[3].target and #d.rows[3].hits==0 and d.rows[3].misses==2)
assert(not d.rows[5].applied and d.rows[5].target.name=="海棠")

-- CASE Wild Spirit reader rejects bad order, duplicate IDs, unsafe strings and excessive values
setup()
local example=spiritExample()
for _,pair in ipairs({
    {"FLW1","FLE1"},{"3349","9999"},{"20:16:38","24:16:38"},{"238,34","0,34"},
    {"238,34","20,34"},{"8,6;","129,6;"},{"8,6;","8,7;"},{"星落","|cffffffffTest"},{"星落","\nStar"},
    {"B,6,56200","B,1,56200"},{"B,6,56200","B,6,1000"},{"B,6,56200","B,99,56200"},
    {"98200,0,0","98200,0,1"},{"H,4,2365","H,2,2365"},{"H,4,2365","H,0,2365"},
    {"H,4,2365","H,7,2365"},{"2365,1","0,1"},{"2365,1","2147483648,1"},{"2365,1","2365,2"},
    {"H,2,2901","H,2,2.901"},{"END","END;END"},{"END",";END"},{"END",""},
}) do
    local bad=example:gsub(pair[1],pair[2],1)
    assert(bad~=example and not F.parseSpirits(bad),pair[2])
end
assert(not F.parseSpirits(SECRET) and not F.parseSpirits(false))
assert(not F.parseSpirits(example..string.rep(" ",32000)))
assert(not F.parseSpirits("FLW1,"..string.rep(" ",30000)..";END"))
Combat=true
assert(not F.parseSpirits(example))

-- CASE Wild Spirit import selects the largest group, protects names, survives bad input and clears on request
setup()
SlashCmdList.FOREVERLENS("荒野之灵")
local v=F.pages.spirits.frame
assert(v.imported and v.box.shown and not v.data)
v.input:SetText(spiritExample())
click(v.load)
assert(v.input:GetText()=="" and v.selected==2 and v.data and v.left.rows[2].chosen.shown)
assert(v.left.rows[2].name.text=="云岫" and v.right.rows[1].name.text=="海棠")
assert(v.right.rows[2].first.text=="致命" and v.left.rows[5].name.text=="海棠 *")
local previous=v.data
v.input:SetText("broken")
click(v.load)
assert(v.bad and v.data==previous and v.selected==2)
F.db.hideNames=true;F.draw()
assert(v.left.rows[2].name.text=="成员 3" and not v.left.rows[2].tip:find("云岫",1,true))
assert(v.right.rows[1].name.text=="成员 2" and not v.right.rows[1].tip:find("海棠",1,true))
click(v.left.rows[3])
assert(v.right.empty.shown and not v.right.rows[1].shown and v.left.rows[3].name.text=="未确认")
click(v.remove)
assert(not v.data and not v.remove.shown and v.intro.shown and not v.left.rows[2].tip)
v.input:SetText(spiritExample())
Combat=true;F.draw()
assert(v.input:GetText()=="" and v.locked.shown and not v.box.shown and not v.load.shown)

-- CASE Wild Spirit drilldown reads only the detonation spell and goes back to the matching meter row
setup()
session(8,"荒野之王",100,10)
F.results[8]={encounter=3349,result="kill",size=10}
Details[8][7].A1.combatSpells={{spellID=1269508,totalAmount=640},{spellID=123,totalAmount=9360}}
Details[8][7].A3.combatSpells={{spellID=1269508,totalAmount=8000}}
F.refresh(true);F.open("Overview")
assert(F.ui.report.spirits.shown)
click(F.ui.report.spirits)
local v=F.pages.spirits.frame
assert(not v.imported and v.intro.shown and v.right.rows[1].name.text=="Test3")
local rows,amount=F.spiritDamage(F.current)
assert(#rows==2 and rows[1].index==3 and rows[2].amount==640 and amount==8640)
click(v.right.rows[1])
assert(F.ui.view=="report" and F.tab=="DamageTaken" and F.ui.selected==3)
SlashCmdList.FOREVERLENS("spirits")
assert(v.imported and v.box.shown)
v.input:SetText(spiritExample())
click(v.load)
click(v.back)
click(F.ui.report.spirits)
assert(not v.imported and v.right.rows[1].name.text=="Test3")
click(v.more)
assert(v.imported and v.selected==1 and v.data.clock=="20:16:38")

-- CASE A missing meter never becomes zero damage or a guessed fixate, deaths require direct evidence
setup()
local r={{person=1,entries={{spell=1269508,amount=100}}},{person=2,entries={{spell=1269508,amount=90}}},
    {person=3,conflictingSpells=true,entries={{spell=1269508,amount=800}}}}
local s={demo=true,stats={DamageTaken={rows=r},Deaths={rows={
    {person=1,lastHit={lethal=true,spell=1269508}},
    {person=2,unconfirmed=true,lastHit={lethal=true,spell=1269508}},
    {person=2,lastHit={lethal=false,spell=1269508}},
    {person=2,lastHit={lethal=true,spell=123}}
}}}}
local rows,sum=F.spiritDamage(s)
assert(#rows==2 and sum==190 and rows[1].lethal and not rows[2].lethal)
SlashCmdList.FOREVERLENS("spirits")
local v=F.pages.spirits.frame
click(v.tabs.items[1])
assert(v.right.empty.shown and v.right.note.text:find("—",1,true))
assert(not v.data and not v.right.rows[1].shown)
