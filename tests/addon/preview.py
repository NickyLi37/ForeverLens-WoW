"""Serialize the synthetic /fl demo and a few mock fights, drawn by the real Lua frame code."""
import json
import os
from run import launch

# Fights for the list and the glance card. Mock members are Test1..TestN.
FIGHTS = """
F.leaveDemo()
local raid = F.zones["2981"].guide
for id = 1, 7 do
    local boss = raid[(id-1) % 4 + 1]
    session(id, id == 4 and "Trash" or boss.name, 60+id*23, 20)
    if id ~= 4 then
        F.results[id] = {result=(id == 3 or id == 7) and "kill" or "wipe", size=20, encounter=boss.encounter}
    end
end
F.refresh(true)
"""
SCENES = {
    "overview": 'F.open("Overview")',
    "damage": 'F.open("DamageDone")',
    "healing": 'F.open("HealingDone")',
    "avoidable": 'F.open("AvoidableDamageTaken")',
    "actions": 'F.open("Interrupts")',
    "deaths": 'F.open("Deaths")',
    "guide": 'F.openGuide("3341")',
    "loot": 'F.openJournal("loot", F.encounters[3349])',
    "settings": 'F.open("Overview"); F.open("settings")',
    "desktop": 'F.open("desktop")',
    "empty": 'F.leaveDemo(); F.open()',
    "picker": FIGHTS + 'F.open("picker")',
    "glance": """
        F.ui.root:Hide()
        local boss = F.encounters[3341]
        session(8, boss.name, 214, 20)
        -- The demo roster with plausible figures, so the card reads like a real kill.
        local cast = {
            {"流光","Starlit","MAGE"}, {"凝霜","Frost","MAGE"}, {"雾行","Mist","ROGUE"}, {"渡鸦","Raven","ROGUE"},
            {"余烬","Ember","WARLOCK"}, {"枫红","Maple","HUNTER"}, {"惊雷","Storm","SHAMAN"}, {"晨风","Dawn","HUNTER"},
            {"霜火","Cinder","WARLOCK"}, {"白露","Dew","MAGE"}, {"云雀","Lark","HUNTER"}, {"青岚","Haze","DRUID"},
            {"燧石","Flint","WARRIOR"}, {"远澜","Tides","SHAMAN"}, {"橡木","Oak","WARRIOR"}, {"铁砧","Anvil","WARRIOR"},
            {"拾穗","Harvest","PRIEST"}, {"林歌","Pine","DRUID"}, {"溪声","Brook","PRIEST"}, {"垂柳","Willow","DRUID"},
        }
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
        Recaps[3][2].spellName = F.T("星辰坠落", "Starfall")
        start(boss.name)
        advance(214)
        finish(boss.name, 1)
        advance(3)
        assert(F.ui.glance.shown)
    """,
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
        if not o.shown or (idx != root.id and o.parent.id not in visible):
            continue
        assert o.kind != "mask", "The panel draws no masks"
        record = {k: o[k] for k in (
            "id kind x y w h layer level alpha align valign wrap size text scale desaturated iconID itemID elide"
        ).split() if o[k] is not None}
        if idx != root.id:
            record["parent"] = o.parent.id
            assert o.at in ("TOPLEFT", None), "Unhandled anchor"
        else:
            record["x"] = record["y"] = 0
        for key in ("uv", "fill", "color", "vertex"):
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
                function ChatEdit_InsertLink() end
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
