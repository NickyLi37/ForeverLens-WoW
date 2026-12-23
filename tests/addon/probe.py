"""Offline WoW Forever API simulation for the separate, optional item probe."""
from pathlib import Path
from lupa.lua51 import LuaRuntime as Lua51
from lupa.lua54 import LuaRuntime as Lua54
import json
import sys

ROOT = Path(__file__).resolve().parents[2]
PROBE = ROOT / "addon" / "ForeverLensProbe"
SNAPSHOT = json.loads((ROOT / "src/gear/loot.json").read_text())
SOURCE = (PROBE / "Probe.lua").read_text()
GAPS = sum(1 for row in SNAPSHOT["items"] if not row[3])
GAPS_CN = sum(1 for row in SNAPSHOT["items"] if not row[1])
MOCK = """
function GetBuildInfo() return "1.60.1", build, "", 16001 end
function GetLocale() return language end
function InCombatLockdown() return combat end
function GetInstanceInfo() return nil,nil,nil,nil,nil,nil,nil,here end
function issecretvalue(x) return rawequal(x, secret) end
secret = setmetatable({}, {__tostring=function() error("secret") end})
function print(s) message = s end
SlashCmdList, events, calls, queue, deferred, cache = {}, {}, {}, {}, {}, {}
function CreateFrame()
    return {RegisterEvent=function(_, e) events[e]=true end,
            SetScript=function(_, _, f) fire=function(e, ...) if events[e] then f(nil,e,...) end end end}
end
C_Timer = {After=function(_,f) queue[#queue+1]=f end}
function flush()
    local times=0
    while #queue>0 do
        times=times+1
        assert(times<80)
        table.remove(queue,1)()
    end
end
local function link(id) return "|cff00ff00|Hitem:"..id..":0:0|h[Private]|h|r" end
C_Item = {}
function C_Item.GetItemInfo(id)
    calls[id]=(calls[id] or 0)+1
    local row = cache[id]
    if not row or deferred[id] then return end
    return row[1],link(wrong or id),row[2],row[3],1,"","",1,row[4],row[5],0,row[6],row[7]
end
function C_Item.RequestLoadItemDataByID(id)
    if deferred[id]=="later" then
        C_Timer.After(1,function() deferred[id]=nil; fire("ITEM_DATA_LOAD_RESULT",id,true) end)
    end
end
function probe() SlashCmdList.FOREVERLENSPROBE() end
function slot(guid, second)
    function GetNumLootItems() return 1 end
    function GetLootSlotLink() return link(918) end
    function GetLootSourceInfo() return guid,1,second,1 end
    fire("LOOT_OPENED")
end
here = 2959
guid = "Creature-0-11-2959-77-246931-AFFFF"
function loot(e, id, alt)
    fire("ENCOUNTER_LOOT_RECEIVED", e, id, link(alt or id), 1, "Private", "Private")
end
"""
SLOTS = {0:"NON_EQUIP_IGNORE", 1:"HEAD", 2:"NECK", 3:"SHOULDER", 5:"CHEST", 6:"WAIST", 7:"LEGS", 8:"FEET",
         9:"WRIST", 10:"HAND", 11:"FINGER", 12:"TRINKET", 13:"WEAPON", 14:"SHIELD", 15:"RANGED", 16:"CLOAK",
         17:"2HWEAPON", 18:"BAG", 20:"ROBE", 21:"WEAPONMAINHAND", 22:"WEAPONOFFHAND", 23:"HOLDABLE",
         25:"THROWN", 26:"RANGEDRIGHT", 28:"RELIC"}


def launch(runtime, language='zhTW', build='71542', db=None, project=18):
    lua = runtime(unpack_returned_tuples=True)
    g = lua.globals()
    g.build, g.language, g.WOW_PROJECT_ID, g.ForeverLensProbeDB = build, language, project, db
    lua.execute(MOCK)
    lua.compile(SOURCE, name='@Probe.lua')('ForeverLensProbe')
    if g.fire:
        g.fire('ADDON_LOADED', 'ForeverLensProbe')
    for i, cn, en, tw, q, level, slot, icon, _, kind, sub in SNAPSHOT['items']:
        if slot not in SLOTS:
            continue
        name = cn if language == 'zhCN' else tw
        kept = '' if not slot and language == 'zhTW' else 'INVTYPE_'+SLOTS[slot]
        g.cache[i] = lua.table_from([name or '測試物品', q, level, kept, icon, kind, sub])
    return lua


def check(runtime):
    foreign = launch(runtime, project=1)
    foreign.execute("assert(not next(events) and not next(SlashCmdList))")
    old = launch(runtime, build="71427", db="old")
    old.execute('probe(); assert(not next(events) and ForeverLensProbeDB=="old" and not next(calls))')
    broken = launch(runtime, db="foreign string")
    broken.execute('probe(); loot(3312,123); assert(ForeverLensProbeDB=="foreign string")')
    lua = launch(runtime)
    g = lua.globals()
    g.all = f'{GAPS}/{GAPS}'
    lua.execute('''
        combat=true; probe(); assert(not next(calls)); combat=false
        deferred[278990]="later"
        probe(); probe(); flush()
        assert(calls[278990]==2 and calls[5191]==1)
        assert(message:find(all))
    ''')
    observed = {i for i in g.calls if i > 20000}
    assert observed == {r[0] for r in SNAPSHOT['items'] if not r[3]}
    assert g.ForeverLensProbeDB.count(';zhTW:') == GAPS + 8
    lua.execute('''
        local before=ForeverLensProbeDB
        here=567
        loot(3312,2111); slot(guid); fire("BOSS_KILL",3312)
        here=2959
        loot(3303,2111); loot(3312,2111,111); loot(secret,2111)
        fire("ENCOUNTER_LOOT_RECEIVED",3312,2111,secret)
        fire("ENCOUNTER_START",3303); fire("ENCOUNTER_END",secret)
        fire("CHAT_MSG_LOOT", "Private")
        slot(secret); slot(guid, guid); slot("GameObject-0-11-2959-77-246931-AFFFF")
        slot("Creature-0-11-2959-77-246932-AFFFF")
        assert(before==ForeverLensProbeDB)
        fire("ENCOUNTER_START",3312)
        fire("ENCOUNTER_END",3312,"Private",1,5,0,{{creatureID=246931,creatureName="Private"}})
        assert(not ForeverLensProbeDB:find("kill:"))
        fire("ENCOUNTER_END",3312,"Private",1,5,1,{{creatureID=secret},secret,{creatureID=246931}})
        fire("BOSS_KILL",3312,"Private")
        slot(guid)
        loot(3312,273031); loot(3312,273031)
        C_LootHistory = {GetSortedDropsForEncounter=function(id)
            assert(id==3312)
            return {{itemHyperlink="|Hitem:101:0|h[Private]|h"}, {itemHyperlink=secret}}
        end}
        fire("LOOT_HISTORY_UPDATE_DROP",3312,9)
        C_EncounterJournal = {GetInstanceForGameMap=function(id) assert(id==2959); return 555 end,
            GetLootInfoByIndex=function(i, jid)
                assert(jid==77)
                if i==1 then return {encounterID=78,itemID=333} end
                if i==2 then return {encounterID=77,itemID=102} end
            end}
        function EJ_GetEncounterInfoByIndex(i, inst) return "", "", 77,nil,nil,inst,3312,2959 end
        probe(); flush()
        assert(not ForeverLensProbeDB:find("Private") and not ForeverLensProbeDB:find("AFFFF"))
    ''')
    sv = g.ForeverLensProbeDB
    assert sv.count(';') == GAPS + 15
    assert all(key in sv.split(';') for key in ['fight:2959:3312', 'kill:2959:3312', 'member:2959:3312:246931'])
    assert all(key in sv.split(';') for key in ['unit:2959:246931:918', 'event:2959:3312:273031',
        'history:2959:3312:101', 'journal:2959:3312:102'])
    cn = launch(runtime, 'zhCN', db=sv)
    cn.execute("probe(); flush(); probe(); flush()")
    out = cn.globals().ForeverLensProbeDB
    assert out.startswith(sv) and out.count(';zhCN:') == GAPS_CN + 8
    assert {i for i in cn.globals().calls if i > 20000} == {r[0] for r in SNAPSHOT['items'] if not r[1]}
    bad = launch(runtime)
    bad.globals().most = f'{GAPS - 5}/{GAPS}'
    bad.execute('''
        cache[278990][1]="[Left Tusk of Umbrinoth]"
        cache[280573][1]=secret
        cache[22345][1]="重生圖騰"
        cache[278459][1]="|cffffffff測試"
        deferred[278488]=true
        probe(); flush()
        assert(message:find(most))
        local prior=ForeverLensProbeDB
        wrong=999
        probe(); flush()
        assert(prior==ForeverLensProbeDB and #queue==0)
    ''')
    other = launch(runtime, 'enUS')
    other.execute('loot(3312,123); probe(); assert(not next(calls) and ForeverLensProbeDB:find("event:"))')
    return out


if __name__ == '__main__':
    out = check(Lua51)
    assert out == check(Lua54)
    if sys.argv[1:] == ['--fixture']:
        print('ForeverLensProbeDB = "' + out + '"')
    else:
        print('PASS probe under Lua 5.1 + 5.4, locale switch, item cache, sources, privacy and combat')
