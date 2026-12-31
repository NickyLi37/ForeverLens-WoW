"""Serialize the synthetic /fl demo and a few mock fights, drawn by the real Lua frame code."""
import json
import os
import sys
from run import LANGUAGES, launch

# The demo roster for pictures of real fights. Mock members are Test1..TestN.
ROSTER = """
local cast = {
    {"流光","Starlit","MAGE"}, {"凝霜","Frost","MAGE"}, {"雾行","Mist","ROGUE"}, {"渡鸦","Raven","ROGUE"},
    {"余烬","Ember","WARLOCK"}, {"枫红","Maple","HUNTER"}, {"惊雷","Storm","SHAMAN"}, {"晨风","Dawn","HUNTER"},
    {"霜火","Cinder","WARLOCK"}, {"白露","Dew","MAGE"}, {"云雀","Lark","HUNTER"}, {"青岚","Haze","DRUID"},
    {"燧石","Flint","WARRIOR"}, {"远澜","Tides","SHAMAN"}, {"橡木","Oak","WARRIOR"}, {"铁砧","Anvil","WARRIOR"},
    {"拾穗","Harvest","PRIEST"}, {"林歌","Pine","DRUID"}, {"溪声","Brook","PRIEST"}, {"垂柳","Willow","DRUID"},
}
"""
# An evening of 29 fights on five bosses, as the meter and the saved list hold it. The last fight
# is the sample, so its report can be told from the sample only by its head.
EVENING = """
F.leaveDemo()
F.loadModule("guide")
local clock = os.time({year=2026, month=12, day=26, hour=20, min=30, sec=20})
time = function() return clock end
date = function(form, at) return os.date(form, at or clock) end
IsInRaid, SendChatMessage = function() return true end, function() end
local raid = F.zones["2981"].guide
local plan = {{1, 0,0,102}, {2, 70,0,112}, {3, 0,221}, {4, 95,132,0,118,160,74,141,152,108,166,127,0,171,149,158,170}, {5, 0,0,178,80,104}}
-- 0 is a fight on the way. The last length of every boss but the newest is a kill.
local pulls, ends = {}, {}
local id, at = 0, clock
for i = #plan, 1, -1 do
    for n = #plan[i], 2, -1 do
        ends[#ends+1] = {boss=raid[plan[i][1]], length=plan[i][n], last=i < 5 and n == #plan[i], at=at}
        at = at-(plan[i][n] > 0 and plan[i][n]+(n == 6 and 298 or n == 5 and i == 5 and 204 or 50) or 40)
    end
end
local facts = {
    [21] = {deaths=17}, [20] = {deaths=19, first=41, spell=1294728, fell=52, till=59, group=6, cause=1294728, hits=5, before=2},
    [19] = {deaths=18, first=130, spell=1271351, fell=164, till=169, group=5, cause=1294728, hits=4, before=3},
}
for i = #ends, 1, -1 do
    local e = ends[i]
    id = id+1
    if e.length == 0 then session(id, F.T("暮光信徒", "Twilight Acolyte"), 34+id, 20)
    elseif i == 1 then feed(id, e.boss.name, F.sample())
    else session(id, e.boss.name, e.length, 20) end
    F.seen[id] = os.date("%H:%M", e.at)
    if e.length > 0 then
        local n = #pulls+1
        local result = e.last and "kill" or "wipe"
        F.results[id] = {result=result, size=20, encounter=e.boss.encounter, pull=n}
        pulls[n] = {n=n, encounter=e.boss.encounter, result=result, map=2981, size=20, length=e.length, when=e.at, at=F.seen[id]}
        local fell = e.length*.7
        local known = facts[n] or e.last and {deaths=n%3, first=n%3 > 0 and fell or nil, spell=n%3 > 0 and 1294728 or nil}
            or {deaths=16+n%4, first=fell-20-n%7, spell=1294728, fell=fell, till=fell+5, group=4+n%3, cause=1294728, hits=3, before=1+n%2}
        for key, value in pairs(known) do pulls[n][key] = value end
    end
end
F.db.pulls = pulls
F.refresh(true)
"""
# The fourth pull, a kill: the sample's figures over a longer fight, with a single death.
KILL = """
local s = F.sample()
local fell = s.stats.Deaths.rows[2]
s.duration, fell.time = 206, 66
s.stats.Deaths.rows = {fell}
local boss = F.zones["2981"].guide[5]
feed(30, boss.name, s, 206/104)
-- A kill takes the boss's whole health and no more. The rest went into the images.
local foes = Data[30][10].combatSources
local whole = foes[1].totalAmount+foes[2].totalAmount
foes[1].totalAmount = 1106400
foes[2].totalAmount = whole-1106400
F.seen[30] = "20:36"
F.results[30] = {result="kill", size=20, encounter=boss.encounter, pull=22}
F.db.pulls[22] = {n=22, encounter=boss.encounter, result="kill", map=2981, size=20, length=206, when=time()+300, at="20:36"}
F.refresh(true)
F.select(1)
"""
# The fifth pull falls apart slowly: the first deaths have nothing in common, and a paladin gives his
# life for a healer.
CAUSE = """
local s = F.sample()
local rows, melee = s.stats.Deaths.rows, F.sample().stats.Deaths.rows[17].entries
local mark
for _, e in ipairs(rows[1].entries) do if e.spell == 1271351 then mark = e end end
for i, at in ipairs({41,44,47,52,63,74,85,96,107,118,126,129,132,135,138,141,143}) do rows[i].time = at end
mark.amount, mark.over, mark.delta, mark.hp = 420, 310, 0, 110
rows[1].entries, rows[2].entries = {mark}, melee
local gift = {spell=19752, name=F.T("神圣干涉","Divine Intervention"), delta=0}
rows[4].entries = {gift, rows[4].entries[2]}
gift.delta, rows[4].entries[2].delta = 0, 2.4
for _, meta in ipairs(F.metrics) do
    for _, row in ipairs(s.stats[meta.key].rows) do if row.person == rows[4].person then row.class = "PALADIN" end end
end
s.duration = 147
local boss = F.zones["2981"].guide[5]
feed(31, boss.name, s, 147/104)
F.seen[31] = "20:42"
F.results[31] = {result="wipe", size=20, encounter=boss.encounter, pull=23}
F.db.pulls[23] = {n=23, encounter=boss.encounter, result="wipe", map=2981, size=20, length=147, when=time()+640, at="20:42"}
F.refresh(true)
F.select(1)
"""
# Names as long as real ones: up to six Chinese characters or twelve letters, some with a realm.
# All of them are invented. "people" is how many fight, and the player has the 14th place and is
# not among the first to fall.
CROWD = """
local cast = LOCALE == "enUS" and {
    "Starlit", "Frostwhisper", "Mistwalker", "Ravenhollow-Graylantern", "Emberheart", "Maplethorn", "Stormkettle", "Dawnrunner", "Cindersworth", "Dewdrop",
    "Larkfeather", "Hazelbrook-Oldharbor", "Flintlocke", "Tidesinger", "Oakenbeard", "Anvilson", "Harvestmoon", "Pinewarden", "Brookhaven", "Willowbark",
} or {
    "流光", "凝霜小筑", "雾行者阿七", "渡鸦不渡我-旧灯塔", "余烬未冷", "枫红似火", "惊雷一闪而过", "晨风", "霜火之心", "白露为霜",
    "云雀高飞", "青岚绕山-晨露湾", "燧石", "远澜听潮声", "橡木老酒", "铁砧与锤", "拾穗人", "林间放歌", "溪声潺潺", "垂柳依依",
}
local sample = F.sample
function F.sample()
    local s = sample()
    local people = CrowdSize or 20
    for _, meta in ipairs(F.metrics) do
        local rows = s.stats[meta.key].rows
        if meta.key ~= "EnemyDamageTaken" then
            local n = #rows
            for i = 1, meta.key == "Deaths" and people > 20 and 14 or people > 20 and n or 0 do
                local row = rows[(i-1)%n+1]
                local twin = {}
                for key, value in pairs(row) do twin[key] = value end
                twin.person, twin.amount = row.person .. "b", (row.amount or 0)*.55
                twin.time = row.time and math.min(s.duration, row.time+7)
                twin.entries = {}
                for j, e in ipairs(row.entries or {}) do
                    local copy = {}
                    for key, value in pairs(e) do copy[key] = value end
                    if meta.key ~= "Deaths" then copy.amount = (e.amount or 0)*.55 end
                    twin.entries[j] = copy
                end
                s.alias[twin.person] = s.alias[row.person]+20
                rows[#rows+1] = twin
            end
            for i, row in ipairs(rows) do
                local n = s.alias[row.person]
                row.name = cast[(n-1)%20+1]
                if n > 20 then row.name = LOCALE == "enUS" and row.name:sub(1, 9) .. "ia" or "小" .. row.name end
                row.mine = n == 14 or nil
            end
        end
    end
    -- The player falls after the raid has begun to. Whoever was the last has the player's own death.
    local falls = s.stats.Deaths.rows
    local last = falls[#falls]
    for _, row in ipairs(falls) do
        for _, key in ipairs(row.mine and {"person", "name", "class", "mine"} or {}) do row[key], last[key] = last[key], row[key] end
    end
    return s
end
"""
# The client measures a string exactly. With the widths of the font in the picture, whatever stands
# behind or below a text is as far from it as in the game.
MEASURE = """
local shared = getmetatable(UIParent).__index
local letters = "[%z\\1-\\127\\194-\\244][\\128-\\191]*"
local function span(text, size)
    local total = 0
    for letter in text:gmatch(letters) do
        total = total+(Widths[letter] or Widths[letter >= "가" and letter <= "힣" and "한" or "国"])
    end
    return total*size
end
function shared:GetUnboundedStringWidth() return span(self:GetText(), self.size or 13) end
function shared:GetStringHeight()
    local size, lines = self.size or 13, 0
    for part in (self:GetText() .. "\\n"):gmatch("(.-)\\n") do
        local at = 0
        lines = lines+1
        -- A line breaks at a space, and between two Chinese characters.
        for word in part:gsub("[\\227-\\233][\\128-\\191]*", "%0\\1"):gmatch("[^ \\1]+[ \\1]*") do
            word = word:gsub("\\1", "")
            if at > 0 and at+span(word:gsub(" $", ""), size) > self.w then lines, at = lines+1, 0 end
            at = at+span(word, size)
        end
    end
    return lines*(size+3)
end
"""
# What the pictures need of the client, and the sample to begin with.
CLIENT = """
RAID_CLASS_COLORS.SHAMAN={r=0,g=.44,b=.87}
RAID_CLASS_COLORS.WARLOCK={r=.53,g=.53,b=.93}
RAID_CLASS_COLORS.PALADIN={r=.96,g=.55,b=.73}
Zone,InstanceID="raid",2981
function GetItemInfo() end
local names = LOCALE=="enUS" and {HEAD="Head",NECK="Neck",SHOULDER="Shoulder",BODY="Shirt",CHEST="Chest",WAIST="Waist",LEGS="Legs",FEET="Feet",WRIST="Wrist",HAND="Hands",FINGER="Finger",TRINKET="Trinket",WEAPON="One-Hand",SHIELD="Off Hand",RANGED="Ranged",CLOAK="Back",["2HWEAPON"]="Two-Hand",TABARD="Tabard",ROBE="Chest",WEAPONMAINHAND="Main Hand",WEAPONOFFHAND="Off Hand",HOLDABLE="Held In Off-hand",THROWN="Thrown",RANGEDRIGHT="Ranged",RELIC="Relic"}
  or {HEAD="头部",NECK="颈部",SHOULDER="肩部",BODY="衬衣",CHEST="胸部",WAIST="腰部",LEGS="腿部",FEET="脚",WRIST="手腕",HAND="手",FINGER="手指",TRINKET="饰品",WEAPON="单手",SHIELD="副手",RANGED="远程",CLOAK="背部",["2HWEAPON"]="双手",TABARD="战袍",ROBE="胸部",WEAPONMAINHAND="主手",WEAPONOFFHAND="副手",HOLDABLE="副手物品",THROWN="投掷",RANGEDRIGHT="远程",RELIC="圣物"}
for k,v in pairs(names) do _G["INVTYPE_"..k]=v end
setup()
F.showDemo()
"""
# The journal and the gear page belong to a hunter with most points in the middle tree. The builds on
# the talent page must come from the recommendation table alone, so no rank is known.
HUNTER = """
function UnitClass() return "Hunter","HUNTER" end
C_ClassTalents = {GetActiveConfigID=function() return 1 end}
C_Traits = {
    GetConfigInfo=function() return {treeIDs={1082}} end,
    GetGroupDisplayInfoByTreeID=function() return {{groupID=11326},{groupID=11363},{groupID=11362}} end,
    GetGroupCurrencyInfo=function(_, groups)
        return {{traitNodeGroupID=groups[1],currencyInfos={{spent=5}}},{traitNodeGroupID=groups[2],currencyInfos={{spent=41}}},
            {traitNodeGroupID=groups[3],currencyInfos={{spent=5}}}}
    end,
}
"""
SCENES = {
    "overview": 'F.open("Overview")',
    "damage": 'F.open("DamageDone")',
    "enemies": 'F.open("EnemyDamageTaken")',
    "spawns": 'F.open("EnemyDamageTaken"); local v=F.sections.Ranking.frame; click(v.rows[2]); click(v.split); click(v.detail.skills)',
    "attackers": 'F.open("EnemyDamageTaken"); local v=F.sections.Ranking.frame; click(v.toTeam); click(v.detail.skills)',
    "enemyimport": 'F.open("enemyImport"); local p=F.pages.enemyImport.frame; p.input:SetText("FLE1,Test boss,00:00:45,31,1;E,Guard #2,70001,1,5400,500,780;N,2,2;P,1482,Amber,500,0;P,1485,Teal,0,780;S,75,Auto Shot,500,0;S,116,Frostbolt,0,780;END"); click(p.load); click(p.taken.skills)',
    "mana": 'F.personalMana.openReport("team")',
    "personal": 'F.personalMana.openReport("me")',
    "healing": 'F.open("HealingDone")',
    "avoidable": 'F.open("AvoidableDamageTaken")',
    "actions": 'F.open("Interrupts")',
    "deaths": 'F.open("Deaths")',
    "guide": HUNTER + 'F.openGuide("3341")',
    "mechanic": 'click(F.ui.tactics.mechs[4])',
    "loot": 'F.openJournal("loot", F.encounters[1084])',
    "loot2": 'F.openJournal("loot", F.encounters[484])',
    "loot4": 'F.openJournal("loot", F.encounters[449])',
    "loot3": 'F.openJournal("loot", F.encounters[3349])',
    "stock": 'local list = F.zones["229"].shelf; F.openJournal("loot", list[#list])',
    "trash": 'F.openGuide("3491"); local list = F.zones["3052"].pages; F.openJournal("guide", list[#list])',
    # Only the languages with a text for it have the fifth page, "before the pull".
    "start": 'F.openGuide("3488"); local before = F.ui.tactics.roles.items[5]; if before then click(before) end',
    "search": 'F.openLoot(F.items[F.loot[1084][2]][F.locale == "zhCN" and 3 or 4])',
    "best": """
        -- Exercise the same equipped frame, labels and pose controls as
        -- the game. The offline viewer supplies the mesh for this frame.
        local create = CreateFrame
        function CreateFrame(kind, ...)
            local m = create(kind, ...)
            if kind == "DressUpModel" then
                function m:SetUnit(unit) assert(unit == "player"); return true end
                function m:TryOn(link) assert(link:match("^item:%d+$")); return 0 end
                function m:SetAnimation(id) self.pose = id end
            end
            return m
        end
        function UnitFactionGroup() return "Alliance" end
        function GetInventoryItemID(_, slot) return ({[3]=280897,[15]=278962,[13]=13965})[slot] end
        F.showBest(false)
        F.ui.best.rows[17].scripts.OnClick()
        CreateFrame = create
        local p = F.ui.best
        assert(p.model:IsVisible() and p.outfit and not p.partial and not p.figure.shown)
        assert(p.poses[1]:IsVisible() and p.model.pose == 0)
        p.poses[2].scripts.OnClick()
        assert(p.ranged and p.model.pose > 0)
    """,
    "talents": """
        F.ui.nav.talents.scripts.OnClick()
        local p = F.ui.best
        assert(p.talentGrid.shown and not p.hero.shown)
        assert(table.concat(p.plan.points, "/") == "7/39/5")
    """,
    "lab": 'F.open("lab")',
    "settings": 'F.open("Overview"); F.open("settings")',
    "desktop": 'F.open("desktop")',
    "empty": 'F.leaveDemo(); F.open("report")',
    "glance": ROSTER + """
        F.ui.root:Hide()
        local m = manaSurface()
        m.gear={[1]=226947,[3]=226951,[5]=226945,[7]=226946,[13]=19288}
        -- Virtuous Crown is the first equipped piece on the fixed MP5 row.
        C_Item.GetItemIconByID = function(id) return id==226947 and 132767 or nil end
        m.buffs[25894]={spellId=25894,duration=3600,expirationTime=Clock+3500}
        fire("UNIT_STATS","player")
        local boss = F.encounters[3341]
        start(boss.name)
        session(8, boss.name, 214, 20)
        -- Plausible figures, so the card reads like a real kill.
        local share = {
            DamageDone = function(i) return i <= 16 and math.floor(812400*(1-(i-1)*.047)) end,
            HealingDone = function(i) return i >= 17 and math.floor(463800*(1-(i-17)*.13)) end,
            Interrupts = function(i) return ({[3]=4, [4]=3, [7]=2})[i] end,
            Dispels = function(i) return ({[17]=6, [19]=4})[i] end,
            Deaths = function(i) return i == 3 and 1 end,
            AvoidableDamageTaken = function(i) return math.floor(9400*(1-(i-1)*.04)) end,
        }
        for _, meta in ipairs(F.metrics) do
            local data, kept = Data[8][meta.index], {}
            for i, row in ipairs(data.combatSources) do
                local who, amount = cast[i], row.totalAmount
                if share[meta.key] then amount = share[meta.key](i) end
                if amount then
                    row.name, row.classFilename, row.isLocalPlayer = F.T(who[1], who[2]), who[3], i == 2
                    row.totalAmount, row.amountPerSecond = amount, amount/214
                    kept[#kept+1] = row
                end
            end
            data.combatSources = kept
        end
        Recaps[3][1].spellName = F.T("星辰坠落", "Starfall")
        advance(44); manaCast(17531)
        advance(33); manaCast(27869)
        advance(94); manaCast(17531)
        advance(43)
        finish(boss.name, 1)
        advance(3)
        assert(F.ui.glance.shown and F.ui.glance.mana.shown)
    """,
    "observed": """
        click(F.ui.glance.mana)
        local p=F.pages.mana.frame.mine.fight
        assert(p.hidden and p.rows[1].id==17531 and p.rows[1].count==2 and #p.rows==6)
        local bonus, fixed
        for _, row in ipairs(p.rows) do
            if row.id==450554 then bonus=row end
            if row.fixed then fixed=row end
        end
        assert(bonus and bonus.count==0 and not bonus.low)
        assert(fixed and fixed.mp5==8 and not fixed.low)
    """,
    # The same page when the client lets the addon read the bar.
    "tracked": """
        F.ui.root:Hide()
        local boss = F.encounters[3341].name
        manaPull(boss)
        session(10, boss, 178, 20)
        finish(boss, 0)
        advance(3)
        F.hideGlance()
        F.personalMana.openReport("me")
        assert(F.pages.mana.frame.mine.fight.rise == 7480)
    """,
    # Every kind of row, more of them than fit, and a record with gaps.
    "crowded": """
        -- Selecting an earlier attempt after this one still needs its set icon.
        local icons = {[18371]=132489,[226947]=132767}
        C_Item.GetItemIconByID = function(id) return icons[id] end
        local function gone(from, length) return {from=from, length=length} end
        local many = {}
        for i = 1, 14 do many[i] = 9+i*11.5 end
        local fight = F.pages.mana.frame.mine.fight
        local record = {name=fight.name, clock="20:41", record=fight.record, result="wipe", duration=178, set=true, fallen=true, deaths={64,171},
            low=.04, lowAt=58, last=.31, under=37.4, rise=9840, other=2230,
            gaps={{why="max",at=52},{why="max",at=102},{why="twin",at=121}},
            level={{at=0,share=1},{at=20,share=.71},{at=40,share=.33},{at=58,share=.04},{at=64},{at=90,share=.42},{at=101,share=.83},
                {at=130,share=.62},{at=150,share=.44},{at=171}}, rows={
                {id=17531,count=2,times={28,150},low=2700,high=4500,net=3420,matched=2,capped=1,charge=300},
                {id=450554,count=14,times=many,low=2800,high=2800,net=2400,matched=12,missed={{at=20.5,why="cast"},{at=32,why="gain"}}},
                {id=27869,count=1,times={29},low=900,high=1500,net=1310,matched=1,inferred=1,inferredNet=true},
                {id=20353,count=9,times={3,4,5,40,41,42,43,120,121},low=540,high=540,net=480,matched=8,missed={{at=3,why="none"}}},
                {id=10058,count=1,times={80},low=1000,high=1200,matched=0,missed={{at=80,why="none"}}},
                {id=31818,count=3,times={12,60,110}},
                {id=29166,count=2,seconds=26,expected=true,spans={gone(44,6),gone(101,20)},during=3890,duringOther=840,low=3000,high=3750},
                {id=16191,count=1,seconds=12,spans={gone(48,12)},during=1180,duringOther=70},
                {id=23684,count=1,seconds=15,spans={gone(118,15)},during=472,duringOther=272,low=0,high=281},
                {id=25894,count=0,seconds=170,steady=true,spans={gone(0,64),gone(90,81)},low=1100,high=1220},
                {id=408510,count=1,seconds=60,spans={gone(62,60)},during=2110,duringOther=610},
                {id=18371,slot=13,count=0,mp5=6}}}
        table.insert(F.personalMana.fights, 1, record)
        F.draw()
        assert(F.pages.mana.frame.mine.fight == record)
    """,
    "unrecorded": 'F.select(#F.history); F.personalMana.openReport("me")',
    "import": 'F.personalMana.openReport("team")',
    "imported": ROSTER + """
        local boss = F.encounters[3341].name
        local text = {"FLM1," .. boss .. ",20:18:34,178,0,20"}
        for i, who in ipairs(cast) do
            local spec = ({MAGE=1482, DRUID=1484, HUNTER=1485, PRIEST=1487, ROGUE=1488, SHAMAN=1489, WARLOCK=1490, WARRIOR=1491})[who[3]]
            local long = i == 17
            text[#text+1] = "P," .. (long and F.T("阿尔忒弥斯的守望者", "Artemisguardian") or F.T(who[1], who[2])) .. "," .. spec .. "," .. (long and 14 or i > 16 and 3 or 1)
            text[#text+1] = "S,17531," .. F.T("特效法力药水", "Major Mana Potion") .. "," .. 5210-i*137 .. "," .. i*31 .. ",3"
            if i > 16 then
                text[#text+1] = "S,25894," .. F.T("强效智慧祝福", "Greater Blessing of Wisdom") .. "," .. 1290-i*9 .. ",42,35"
                text[#text+1] = "B,29166," .. F.T("激活", "Innervate") .. ",20.0,1,0,3000,3375"
            end
            if long then
                for n, extra in ipairs({{27869,"黑暗符文","Dark Rune"},{450554,"刹那洞见 · 坚贞 4 件","Sudden Insight · Virtuous 4pc"},{16191,"法力之潮","Mana Tide"},
                    {10494,"法力之泉","Mana Spring"},{20353,"智慧审判","Judgement of Wisdom"},{12051,"唤醒","Evocation"},{22734,"饮用","Drink"},{17530,"超强法力药水","Superior Mana Potion"},{6117,"魔甲术","Mage Armor"}}) do
                    text[#text+1] = "S," .. extra[1] .. "," .. F.T(extra[2], extra[3]) .. "," .. 1500-n*140 .. "," .. n*7 .. "," .. n
                end
                text[#text+1] = "B,23684," .. F.T("蓝龙光环", "Aura of the Blue Dragon") .. ",41.5,3,1,-,-"
                text[#text+1] = "B,408510," .. F.T("水之护盾", "Water Shield") .. ",170.0,1,0,-,-"
            end
        end
        text[#text+1] = "END"
        local v = F.pages.mana.frame.team
        v.input:SetText(table.concat(text, ";") .. "\\n")
        click(v.load)
        assert(v.data, v.error)
    """,
    # A five-player dungeon kill, by far the most common group.
    "five": """
        F.ui.root:Hide()
        F.hideGlance()
        Zone, InstanceID = "party", 329
        local boss = F.encounters[484]
        -- The client numbers its segments in the order of the fights. The scenes before this one had 8 and 10.
        session(11, boss.name, 96, 5)
        local names = {[133]={"火球术","Fireball",135812}, [116]={"寒冰箭","Frostbolt",135846}, [2136]={"火焰冲击","Fire Blast",135807},
            [6603]={"近战攻击","Melee",132223}, [2061]={"快速治疗","Flash Heal",135907}, [139]={"恢复","Renew",135953},
            [1752]={"影袭","Sinister Strike",136189}, [75]={"自动射击","Auto Shot",132369}, [585]={"惩击","Smite",135924}}
        local known, icon = C_Spell.GetSpellName, C_Spell.GetSpellTexture
        C_Spell.GetSpellName = function(id) return names[id] and F.T(names[id][1], names[id][2]) or known(id) end
        C_Spell.GetSpellTexture = function(id) return names[id] and names[id][3] or icon(id) end
        local cast = {{"流光","Starlit","MAGE"}, {"雾行","Mist","ROGUE"}, {"枫红","Maple","HUNTER"}, {"拾穗","Harvest","PRIEST"}, {"橡木","Oak","WARRIOR"}}
        local uses = {{{133,.58},{116,.27},{2136,.15}}, {{1752,.55},{6603,.45}}, {{75,.62},{6603,.38}}, {{2061,.64},{139,.36}}, {{6603,1}}}
        local share = {
            DamageDone = function(i) return ({61200,54800,49900,3100,30400})[i] end,
            HealingDone = function(i) return i == 4 and 88400 end,
            Interrupts = function(i) return ({[2]=5,[5]=3})[i] end,
            Dispels = function(i) return i == 4 and 4 end,
            Deaths = function(i) return i == 1 and 1 end,
            Absorbs = function(i) return i == 4 and 12400 end,
            DamageTaken = function(i) return ({9800,14100,7200,5100,96300})[i] end,
            AvoidableDamageTaken = function(i) return ({6100,8400,1200})[i] end,
        }
        for _, meta in ipairs(F.metrics) do
            local data, kept = Data[11][meta.index], {}
            for i, row in ipairs(data.combatSources) do
                local amount = share[meta.key](i)
                if amount then
                    row.name, row.classFilename, row.isLocalPlayer = F.T(cast[i][1], cast[i][2]), cast[i][3], i == 3
                    row.totalAmount, row.amountPerSecond = amount, amount/96
                    kept[#kept+1] = row
                    if Details[11] and Details[11][meta.index] and Details[11][meta.index][row.sourceGUID] then
                        local list = {}
                        for n, use in ipairs(uses[i]) do list[n] = {spellID=use[1], totalAmount=math.floor(amount*use[2])} end
                        Details[11][meta.index][row.sourceGUID].combatSpells = list
                    end
                end
            end
            data.combatSources = kept
        end
        for _, recap in pairs(Recaps) do for _, e in ipairs(recap) do e.spellName = F.T("暗影箭", "Shadow Bolt") end end
        F.results[11] = {result="kill", size=5, encounter=484}
        F.refresh(true)
        F.select(1)
        F.open("Overview")
    """,
    "fivedmg": 'F.open("DamageDone")',
    "guide2": 'F.openGuide("3491")',
    # Five bosses are down tonight. The page is read before the next pull.
    "ahead": """
        function time() return 1767096000 end
        for n = 1, 5 do
            F.db.pulls[n] = {n=n, encounter=3336+n, result="kill", map=2981, when=1767092400+n*600, at="21:"..n.."0"}
        end
        F.openGuide("3342")
        local items = F.ui.tactics.roles.items
        click(items[#items])
    """,
    "locked": 'F.hideGlance(); start("Test"); F.open("DamageDone")',
}
# These run in a client of their own.
REPORTS = {
    "wipe": EVENING + 'F.open("Overview")',
    "recent": 'F.open("home")',
    "evening": 'F.show("evening")',
    "emptydungeon": 'click(F.pages.evening.frame.filter.items[3])',
    "raidlist": 'F.showFights(F.zones["2981"])',
    # The card that comes after that pull, with the record of a mage.
    "wipecard": """
        F.ui.root:Hide()
        local record = F.sample().personal
        F.glance({encounter=F.current.encounter, result="wipe", personal=record[1] or record})
        F.draw()
    """,
    "kill": KILL + 'F.open("Overview")',
    "cause": CAUSE + 'F.open("Overview")',
    "causedeaths": 'F.open("Deaths"); click(F.sections.Deaths.frame.roll.rows[4])',
    "causeevening": 'F.show("evening")',
    "causecard": 'F.ui.root:Hide(); F.glance({encounter=F.current.encounter, result="wipe"}); F.draw()',
}
# A failed pull of twenty and of forty with names of a real length, each evening in a client of its own.
def crowd(people):
    # The game never says what the best of them did, and what he can do about it.
    silent = """
        local s = F.current
        local row = s.stats.DamageDone.rows[1]
        Details[s.id], row.entries, row.tries = {}, nil, 9
        click(F.sections.Ranking.frame.rows[1]); F.draw()
    """
    return {
        f"wipe{people}": CROWD + f"CrowdSize = {people}\n" + EVENING + 'F.open("Overview")',
        f"wipecard{people}": REPORTS["wipecard"],
        f"deaths{people}": 'F.ui.root:Show(); F.open("Deaths")',
        f"damage{people}": 'F.open("DamageDone")',
        f"mine{people}": """
            for _, b in ipairs(F.sections.Ranking.frame.rows) do if b.row and b.row.mine then click(b); break end end
        """,
        f"silent{people}": silent,
    }

# The pages of a client without a fight to show. Each starts in one of its own before the addon
# loads: the introduction, a city, an instance before the first pull, and what lies in between.
MAGE = 'function UnitClass() return ({zhCN="法师",zhTW="法師",deDE="Magier",esES="Mago",esMX="Mago",koKR="마법사",ptBR="Mago",ruRU="Маг"})[LOCALE] or "Mage", "MAGE" end\n'
RAID = 'Zone, InstanceID = "raid", 2981\n'
VISIT = RAID + """
local now = 1798340400
function time() return now end
function date(form, at) return at and os.date("!" .. form, at) or WallClock end
local pulls = {}
for i, one in ipairs({{3337,"kill"},{3338,"kill"},{3339,"kill"},{3340,"kill"},{3341,"wipe"},{3341,"wipe"},{3341,"wipe"}}) do
    pulls[i] = {n=i, encounter=one[1], result=one[2], map=2981, length=200, when=now-86400+i*300, size=20}
end
ForeverLensDB = {pulls=pulls}
"""
# The client never tells how the fight with these two ended.
INFERRED = """
Zone, InstanceID = "party", 329; setup()
local boss = F.encounters[3760]
local s = F.sample()
for _, meta in ipairs(F.metrics) do
    local rows = s.stats[meta.key].rows
    for j=#rows,1,-1 do if s.alias[rows[j].person]>5 then table.remove(rows,j) end end
end
s.stats.EnemyDamageTaken.rows, s.stats.Deaths.rows = {}, {}
squad(5); engage(3760, boss.name, 5); advance(51)
s.duration = 54; feed(1, boss.name, s, 54/104)
combat(false); advance(4)
"""
FRESH = {
    "intro": 'Advanced, Newcomer = "0", true; setup(); F.open()',
    "introagain": 'setup(); F.open(); F.pages.intro.open(true)',
    "again": 'setup(); F.open("report")',
    "oneboss": RAID + """
        setup()
        local boss = F.encounters[3341]
        local s = F.sample()
        local fell = s.stats.Deaths.rows[2]
        s.duration, fell.time, s.stats.Deaths.rows = 206, 66, {fell}
        start(boss.name); advance(s.duration); feed(1,boss.name,s,206/104); finish(boss.name,1); advance(8)
        F.open("evening")
    """,
    "partylist": """
        Zone, InstanceID = "party", 329; setup()
        local boss = F.encounters[478]
        local s = F.sample()
        -- Keep three damage dealers, a tank and a healer. The kill is clean.
        for _, meta in ipairs(F.metrics) do
            local rows = s.stats[meta.key].rows
            for j=#rows,1,-1 do
                if s.alias[rows[j].person]>5 then table.remove(rows,j) end
            end
        end
        for _, row in ipairs(s.stats.Deaths.rows) do
            for _, hit in ipairs(row.entries) do hit.by, hit.melee = boss.name, true end
        end
        s.stats.EnemyDamageTaken.rows = {}
        for i, seconds in ipairs({104,78}) do
            WallClock, s.duration = i==1 and "21:39" or "21:42", seconds
            if i==2 then s.stats.Deaths.rows = {} end
            Combat=true; fire("PLAYER_REGEN_DISABLED"); fire("ENCOUNTER_START",478,boss.name,1,5)
            advance(seconds); feed(i,boss.name,s,seconds/104); fire("ENCOUNTER_END",478,boss.name,1,5,i-1)
            Combat=false; fire("PLAYER_REGEN_ENABLED"); advance(8)
        end
        F.open("evening")
    """,
    "spirits": 'setup(); SlashCmdList.FOREVERLENS("spirits"); local p=F.pages.spirits.frame; p.input:SetText(spiritExample()); click(p.load)',
    "spiritimport": 'setup(); SlashCmdList.FOREVERLENS("spirits")',
    # What the companion app copied for another page. The button leads there with it.
    "wrongpaste": 'setup(); SlashCmdList.FOREVERLENS("enemies import"); F.pages.enemyImport.frame.input:SetText(spiritExample())',
    "wrongmana": 'setup(); SlashCmdList.FOREVERLENS("mana team"); F.pages.mana.frame.team.input:SetText(spiritExample())',
    "spiritmeter": """
setup()
session(8,"荒野之王",100,10)
F.results[8]={encounter=3349,result="kill",size=10}
for i=1,6 do Details[8][7]["A"..i].combatSpells={{spellID=1269508,totalAmount=(11-i)*1000}} end
F.refresh(true); F.open("Overview"); click(F.ui.report.spirits)
""",
    "inferred": INFERRED + 'F.open("evening")',
    "inferredcard": INFERRED,
    "home": 'setup(); F.open("home")',
    "homelast": 'setup(); F.open("home"); for i=1,4 do click(F.pages.home.frame.next) end',
    "listempty": 'for i=1,30 do session(i, "Unknown", 23, 2) end; setup(); F.open("evening")',
    "homezone": RAID + 'setup(); F.open("home")',
    "zone": VISIT + 'setup(); F.open("report")',
    "statecombat": 'setup(); start("Test"); F.open("report")',
    "statemeteroff": 'ForeverLensDB = {gameMeter=false}; MeterOption = "0"; setup(); F.open("report")',
    "statemeter": 'C_DamageMeter.GetAvailableCombatSessions = function() end; setup(); F.open("report")',
    "stateunmatched": """
        setup()
        local boss = F.encounters[3341]
        start(boss.name); advance(104)
        session(1, "Unknown", 41, 20); session(2, "Unknown", 38, 20)
        finish(boss.name, 0); advance(12)
        F.open("report")
    """,
    "stateraids": 'ForeverLensDB = {autoParty=false}; setup(); F.open("report")',
    "staterecording": RAID + 'setup(); F.open("report")',
    "stateadvanced": 'Advanced = "0"\n' + RAID + 'setup(); F.open("report")',
    "statepositions": 'Logging, LogFormat = true, "0"; setup(); F.open("report")',
    "stateoff": 'ForeverLensDB = {auto=false}; setup(); F.open("report")',
    "statekind": 'ForeverLensDB = {autoParty=false}; Zone, InstanceID = "party", 36; setup(); F.open("report")',
    "statepaused": RAID + 'setup(); Logging = false; advance(2); SlashCmdList.FOREVERLENS("status"); F.open("report")',
    "statepvp": 'Zone, InstanceID = "pvp", 489; setup(); F.open("report")',
    "linkbox": 'setup(); F.open(); F.copy.show(F.links[1].key)',
    "linkboxmac": 'function IsMacClient() return true end; setup(); F.open(); F.copy.show("releases")',
    "logbox": 'setup(); F.open(); F.toggleMenu("desktop")',
    # Twenty in a raid group, three of them offline, one on a loading screen. The second one went in.
    "labraid": """
        local m = formRaid("raid", nil, 20)
        C_ChatInfo.SendAddonMessage = function(tag, text) fire("CHAT_MSG_ADDON", tag, text, "RAID", "Third") return 0 end
        C_UnitAuras = {GetBuffDataByIndex=function(unit, n)
            local i = tonumber(unit:match("%d+"))
            local id = ({17627, 24799})[i%3 == 0 and n or i%2 == 0 and n+1 or 3]
            return n < 3 and (id and {spellId=id} or n == 1 and {spellId=465}) or nil
        end}
        m.locations[3] = F.T("海加尔山", "Mount Hyjal")
        GetRealZoneText = function() return m.locations[3] end
        for i = 8, 10 do m.offline[i] = true end
        for i = 11, 17 do m.near[i] = true end
        m.locations[7] = nil
        m.locations[2] = F.zones["2981"].name
        fire("CHAT_MSG_ADDON", "ForeverLens", "A1 2981 1 999999", "RAID", "Else")
        advance(6)
        F.open("lab")
    """,
    "locks": 'C_AddOns.DoesAddOnExist = function(name) return name ~= "ForeverLens_Journal" end; DisabledAddOns.ForeverLens_BiS = true; setup(); F.open("settings")',
}


def vector(t):
    return [t[i + 1] for i in range(len(t))] if t is not None else None


def collect(g, root):
    assert root.shown and g.Violations == 0
    assert root.w * root.scale <= g.UIParent.w and root.h * root.scale <= g.UIParent.h
    visible = {}
    for idx in range(root.id, len(g.UIObjects) + 1):
        o = g.UIObjects[idx]
        # Font objects have no parent and are never drawn themselves.
        if not o.shown or (idx != root.id and (o.parent is None or o.parent.id not in visible)):
            continue
        assert o.kind != "mask", "The panel draws no masks"
        record = {k: o[k] for k in (
            "id kind x y w h layer sublevel level alpha align valign wrap size text scale desaturated iconID itemID elide shadow"
        ).split() if o[k] is not None}
        if o.kind == "EditBox" and o.selected:
            record["selected"] = vector(o.marker)
        if idx != root.id:
            record["parent"] = o.parent.id
            assert o.at in ("TOPLEFT", None), "Unhandled anchor"
        else:
            record["x"] = record["y"] = 0
        if o.kind == "DressUpModel":
            p = g.F.ui.best
            assert p.model.id == idx and len(p.rows) == 17
            record["outfit"] = [row.itemID or 0 for row in vector(p.rows)]
            record["ranged"] = bool(p.ranged)
            record["stance"] = p.model.pose
            record["horde"] = bool(p.horde)
        for key in ("uv", "fill", "color", "vertex", "grad"):
            if o[key] is not None:
                record[key] = vector(o[key])
        visible[idx] = record
    return list(visible.values())


def client(lang, widths):
    lua = launch(locale=lang)
    if widths:
        lua.globals().Widths = lua.table_from(widths)
        lua.execute(MEASURE)
    return lua


def show(g, name, scene):
    print(json.dumps({
        "name": name + "-" + scene,
        "objects": collect(g, g.F.ui.glance if scene == "glance" or scene.endswith("card") or scene.startswith("wipecard") else g.F.ui.root),
    }, ensure_ascii=True, separators=(',', ':')))


def check():
    """Runs the scenes of the open window in every language and draws nothing. The pictures of all ten
    languages are only made before a release, and a scene can click what only some of them have."""
    for lang in LANGUAGES:
        for scenes in (SCENES, REPORTS, crowd(20), crowd(40)):
            lua = client(lang, None)
            lua.execute(CLIENT)
            for scene, action in scenes.items():
                try:
                    lua.execute(action)
                except Exception as error:
                    raise AssertionError(f"{lang}, scene {scene}: {error}") from None
    print(f"PASS every scene of the previews runs in {len(LANGUAGES)} languages")


def main():
    wanted = set(filter(None, os.getenv("FL_PREVIEW_SCENES", "").split(",")))
    codes = os.getenv("FL_PREVIEW_LOCALES", "zhCN,enUS").split(",")
    widths = json.loads(os.getenv("FL_PREVIEW_WIDTHS", "{}"))
    for lang in codes:
        tag = {"zhCN": "zh", "enUS": "en"}.get(lang, lang)
        for theme in ("dark", "light"):
            prefix = tag + "-" + theme
            def selected(scene):
                return not wanted or prefix + "-" + scene in wanted
            for scenes in (SCENES, REPORTS, crowd(20), crowd(40)):
                # Actions in each series share a window, so run the setup through the last requested scene.
                names = [scene for scene in scenes if selected(scene)]
                if not names:
                    continue
                lua = client(lang, widths)
                lua.execute(CLIENT)
                g = lua.globals()
                g.F.db.light = theme == "light"
                for scene, action in scenes.items():
                    lua.execute(action)
                    if selected(scene):
                        show(g, prefix, scene)
                    if scene == names[-1]:
                        break
            for scene, action in FRESH.items():
                if not selected(scene):
                    continue
                lua = client(lang, widths)
                g = lua.globals()
                lua.execute(MAGE + action)
                g.F.db.light = theme == "light"
                g.F.draw()
                show(g, prefix, scene)


if __name__ == '__main__':
    check() if '--check' in sys.argv else main()
