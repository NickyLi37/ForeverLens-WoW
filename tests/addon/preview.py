"""Serialize the synthetic /fl demo and a few mock fights, drawn by the real Lua frame code."""
import json
import os
from run import launch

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
# Fights for the list.
FIGHTS = ROSTER + """
F.leaveDemo()
F.loadModule("guide")
local raid = F.zones["2981"].guide
for id = 1, 7 do
    local boss = raid[(id-1) % 4 + 1]
    session(id, id == 4 and "Trash" or boss.name, 60+id*23, 20)
    if id ~= 4 then
        F.results[id] = {result=(id == 3 or id == 7) and "kill" or "wipe", size=20, encounter=boss.encounter}
    end
    F.seen[id] = "21:" .. 10+id*5
    for _, metric in pairs(Data[id]) do
        for i, row in ipairs(metric.combatSources) do
            row.name, row.classFilename = F.T(cast[i][1], cast[i][2]), cast[i][3]
        end
    end
end
for _, recap in pairs(Recaps) do recap[1].spellName = F.T("星辰坠落", "Starfall") end
F.refresh(true)
"""
SCENES = {
    "overview": 'F.open("Overview")',
    "damage": 'F.open("DamageDone")',
    "enemies": 'F.open("EnemyDamageTaken")',
    "mana": 'F.open("mana")',
    "personal": 'click(F.pages.mana.frame.modes.items[1])',
    "tracked": 'click(F.pages.mana.frame.mine.fights[3])',
    "healing": 'F.open("HealingDone")',
    "avoidable": 'F.open("AvoidableDamageTaken")',
    "actions": 'F.open("Interrupts")',
    "deaths": 'F.open("Deaths")',
    "guide": 'F.openGuide("3341")',
    "loot": 'F.openJournal("loot", F.encounters[1084])',
    "loot2": 'F.openJournal("loot", F.encounters[484])',
    "loot4": 'F.openJournal("loot", F.encounters[449])',
    "loot3": 'F.openJournal("loot", F.encounters[3349])',
    "stock": 'local list = F.zones["229"].shelf; F.openJournal("loot", list[#list])',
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
        function UnitClass() return "Hunter","HUNTER" end
        function UnitFactionGroup() return "Alliance" end
        function GetInventoryItemID(_, slot) return ({[3]=280897,[15]=278962,[13]=13965})[slot] end
        -- Select a hunter by highest branch, without learned ranks. The builds
        -- on the next page must come from the recommendation table alone.
        C_SpecializationInfo = {
            GetSpecializationInfo=function(i)
                return i, nil, nil, nil, nil, nil, ({5,41,5})[i]
            end,
        }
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
    "empty": 'F.leaveDemo(); F.open()',
    "picker": FIGHTS + 'F.open("picker")',
    "glance": ROSTER + """
        F.ui.root:Hide()
        local m = manaSurface()
        m.gear={[1]=226947,[3]=226951,[5]=226945,[7]=226946,[13]=19288}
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
        local p=F.pages.mana.frame.mine.selected
        assert(p.hidden and p.rows[1].count==2 and #p.rows==5 and not p.rows[5].low)
    """,
    # A five-player dungeon kill, by far the most common group.
    "five": """
        F.ui.root:Hide()
        F.hideGlance()
        Zone, InstanceID = "party", 329
        local boss = F.encounters[484]
        session(9, boss.name, 96, 5)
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
            local data, kept = Data[9][meta.index], {}
            for i, row in ipairs(data.combatSources) do
                local amount = share[meta.key](i)
                if amount then
                    row.name, row.classFilename, row.isLocalPlayer = F.T(cast[i][1], cast[i][2]), cast[i][3], i == 3
                    row.totalAmount, row.amountPerSecond = amount, amount/96
                    kept[#kept+1] = row
                    if Details[9] and Details[9][meta.index] and Details[9][meta.index][row.sourceGUID] then
                        local list = {}
                        for n, use in ipairs(uses[i]) do list[n] = {spellID=use[1], totalAmount=math.floor(amount*use[2])} end
                        Details[9][meta.index][row.sourceGUID].combatSpells = list
                    end
                end
            end
            data.combatSources = kept
        end
        for _, recap in pairs(Recaps) do for _, e in ipairs(recap) do e.spellName = F.T("暗影箭", "Shadow Bolt") end end
        F.results[9] = {result="kill", size=5, encounter=484}
        F.refresh(true)
        F.select(1)
        F.open("Overview")
    """,
    "fivedmg": 'F.open("DamageDone")',
    "guide2": 'F.openGuide("3491")',
    "locked": 'F.hideGlance(); start("Test"); F.open("DamageDone")',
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
            "id kind x y w h layer level alpha align valign wrap size text scale desaturated iconID itemID elide shadow"
        ).split() if o[k] is not None}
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


def main():
    codes = os.getenv("FL_PREVIEW_LOCALES", "zhCN,enUS").split(",")
    for lang in codes:
        tag = {"zhCN": "zh", "enUS": "en"}.get(lang, lang)
        for theme in ("dark", "light"):
            lua = launch(locale=lang)
            lua.execute("""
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
            """)
            g = lua.globals()
            g.F.db.light = theme == "light"
            for scene, action in SCENES.items():
                lua.execute(action)
                print(json.dumps({
                    "name": "-".join((tag, theme, scene)),
                    "objects": collect(g, g.F.ui.glance if scene == "glance" else g.F.ui.root),
                }, ensure_ascii=True, separators=(',', ':')))


if __name__ == '__main__':
    main()
