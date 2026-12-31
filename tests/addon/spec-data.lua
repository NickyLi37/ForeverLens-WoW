-- Guide data that are newer than the main addon. The desktop app can replace them on their own.

-- CASE The advice after a fight comes from the loaded guide, and a boss the addon does not know is left out
assert(not C_AddOns.IsAddOnLoaded("ForeverLens_Journal"))
local boss,gone=F.encounters[3349],F.encounters[3491]
local before,fight={},{encounter=3349}
for spell,how in pairs(boss.advice) do before[spell]=how;boss.advice[spell]="旧的说法" end
-- Some spells have an answer of the review itself, which comes first.
local spell
for id in pairs(before) do if F.advice(fight,id)=="旧的说法" then spell=id end end
assert(F.advice(fight,spell)=="旧的说法")
F.encounters[3491]=nil
-- The same for trash and for an instance.
local zone,far,trash=F.zones["3052"],F.zones["249"],{}
for id,how in pairs(zone.advice) do trash[id]=how;zone.advice[id]="旧的说法" end
local foes=zone.foes
zone.foes=nil
F.zones["249"]=nil
assert(next(trash) and C_AddOns.LoadAddOn("ForeverLens_Journal") and F.moduleState("guide")=="ready")
for id,how in pairs(trash) do assert(zone.advice[id]==how,tostring(id)) end
for npc,id in pairs(foes) do assert(zone.foes[npc]==id and trash[id],tostring(npc)) end
assert(#zone.trash>3 and zone.trash[1].spell and not far.trash)
-- One answer for every number of a mechanic, the same as on its card.
local cards={}
for _,m in ipairs(boss.mechanics) do cards[m.how]=true end
for id,how in pairs(before) do assert(boss.advice[id]==how and cards[how],tostring(id)) end
assert(F.advice(fight,spell)==before[spell])
assert(not gone.guide and not gone.mechanics and #boss.guide==3 and F.encounters[3337].guide)

-- CASE The data files name no version, and the last file of each module does
F.version="9.9.9"
assert(C_AddOns.LoadAddOn("ForeverLens_Journal") and C_AddOns.LoadAddOn("ForeverLens_BiS"))
assert(F.moduleState("guide")=="outdated" and F.moduleState("best")=="outdated")
F.built={}
assert(F.moduleState("guide")=="incomplete" and F.moduleState("best")=="incomplete")
