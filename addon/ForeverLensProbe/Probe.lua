-- Optional standalone collector. This is never loaded by ForeverLens itself.
local addon = ...
local version, build, _, interface = GetBuildInfo()
if WOW_PROJECT_ID ~= 18 or interface ~= 16001 then return end
local locale = GetLocale()
local header = "FLP1:1.60.1.71542"
local supported = header == "FLP1:" .. version .. "." .. tostring(build)
local map, encounter, npc = 2959, 3312, 246931
local controls = {1156, 5191, 5192, 5193, 5194, 6473, 11815, 11946}
local missing = {
    zhCN = {249523, 278990, 280603},
    zhTW = {22345, 249523, 278452, 278459, 278488, 278608, 278613, 278655, 278678, 278685,
        278913, 278915, 278917, 278922, 278923, 278924, 278925, 278926, 278946,
        278948, 278951, 278956, 278970, 278972, 278973, 278974, 278985, 278986,
        278987, 278988, 278989, 278990, 278991, 279863, 280573, 280603, 286639,
        286995, 287035, 287038, 287039, 287042, 287043, 287046},
}
local function message(cn, tw, en)
    print("ForeverLens · " .. (locale == "zhCN" and cn or locale == "zhTW" and tw or en))
end

-- Never operate on protected values, even in an event payload.
local function readable(...)
    if not issecretvalue then return true end
    for i = 1, select("#", ...) do
        if issecretvalue((select(i, ...))) then return false end
    end
    return true
end
local function locked()
    local busy = InCombatLockdown()
    return not readable(busy) or busy
end
local function linkID(link)
    if not readable(link) or type(link) ~= "string" then return end
    local id = link:match("|Hitem:(%d+):") or link:match("|Hitem:(%d+)|h")
    if id then return tonumber(id) end
end

-- Keep just one bounded string. Do not store hyperlinks, GUIDs, recipients,
-- time, realm, character, account, chat, or any other SavedVariables.
local rows, items, ready = {}, {}, false
local function save()
    ForeverLensProbeDB = header .. (#rows > 0 and ";" .. table.concat(rows, ";") or "")
end
local function restore()
    local old = ForeverLensProbeDB
    if old ~= nil then
        if type(old) ~= "string" or #old > 30000 or (old ~= header and
            old:sub(1, #header + 1) ~= header .. ";") then return end
        for row in old:sub(#header + 1):gmatch(";([^;]+)") do
            if #rows >= 256 then return end
            local key = row:match("^(zh[CT][NW]:%d+):") or row
            if items[key] then return end
            rows[#rows+1], items[key] = row, #rows+1
        end
    end
    ready = true
end
local function keep(key, row)
    local i = items[key]
    if not i then
        if #rows >= 256 then return end
        i = #rows+1
        items[key] = i
    end
    rows[i] = row
end

local function nameFor(id)
    local get = (C_Item and C_Item.GetItemInfo) or GetItemInfo
    if not get then return end
    local name, link, quality, level, _, _, _, _, slot, texture, _, class, sub = get(id)
    if not readable(name, link, quality, level, slot, texture, class, sub)
        or linkID(link) ~= id or type(name) ~= "string" or #name > 180
        or not name:find("[\228-\233]") or name:find('[%z\1-\31\127|<>\\":;%[%]]')
        or (id == 22345 and (name == "重生圖騰" or name == "重生图腾"))
        or type(slot) ~= "string" or slot ~= "" and not slot:match("^INVTYPE_[A-Z0-9_]+$")
        or type(quality) ~= "number" or type(level) ~= "number"
        or type(texture) ~= "number" or type(class) ~= "number" or type(sub) ~= "number" then return end
    -- Clients name what is not worn in either way.
    if slot == "" then slot = "INVTYPE_NON_EQUIP_IGNORE" end
    local key = locale .. ":" .. id
    keep(key, table.concat({key, quality, level, slot, texture, class, sub, name}, ":"))
    return true
end

local function observe(row)
    if items[row] then return end
    keep(row, row)
    save()
end
local function validID(id)
    return readable(id) and type(id) == "number" and id >= 1 and id <= 9999999 and id % 1 == 0
end
local function drop(kind, id)
    if validID(id) then
        observe(table.concat({kind, map, kind == "unit" and npc or encounter, id}, ":"))
    end
end
local function inDalaran()
    local here = select(8, GetInstanceInfo())
    return readable(here) and here == map
end
local function lootSlots()
    if not GetLootSourceInfo or not inDalaran() then return end
    local count = GetNumLootItems()
    if not readable(count) or type(count) ~= "number" then return end
    for i = 1, math.min(count, 100) do
        -- Multi-source AoE loot is ambiguous, even when one GUID matches.
        local guid, quantity, nextSource = GetLootSourceInfo(i)
        if readable(guid, quantity, nextSource) and not nextSource and type(guid) == "string"
            and type(quantity) == "number" and quantity > 0
            and guid:match("^Creature%-%d+%-%d+%-%d+%-%d+%-(%d+)%-") == tostring(npc) then
            drop("unit", linkID(GetLootSlotLink(i)))
        end
    end
end
local function history()
    if not C_LootHistory or not C_LootHistory.GetSortedDropsForEncounter then return end
    local list = C_LootHistory.GetSortedDropsForEncounter(encounter)
    if not readable(list) or type(list) ~= "table" then return end
    for _, info in ipairs(list) do
        if readable(info) and type(info) == "table" then drop("history", linkID(info.itemHyperlink)) end
    end
end
-- Some builds expose the APIs but have no JournalEncounter tables. Require
-- both identifier spaces to agree. Do not select a tier, encounter or filter.
local function journal()
    local ej = C_EncounterJournal
    if not (ej and ej.GetInstanceForGameMap and ej.GetLootInfoByIndex and EJ_GetEncounterInfoByIndex) then return end
    local instance = ej.GetInstanceForGameMap(map)
    if not readable(instance) or type(instance) ~= "number" or instance < 1 then return end
    for i = 1, 40 do
        local _, _, jid, _, _, parent, did, gameMap = EJ_GetEncounterInfoByIndex(i, instance)
        if not readable(jid, parent, did, gameMap) or not jid then break end
        if did == encounter and parent == instance and gameMap == map then
            for j = 1, 100 do
                local info = ej.GetLootInfoByIndex(j, jid)
                if not readable(info) or type(info) ~= "table" then break end
                if readable(info.encounterID) and info.encounterID == jid then drop("journal", info.itemID) end
            end
            break
        end
    end
end

local running, pending = false, {}
local function finish()
    running = false
    pending = {}
    save()
    local found, anchors, drops = 0, 0, 0
    local targets = missing[locale] or {}
    for _, id in ipairs(targets) do if items[locale .. ":" .. id] then found = found + 1 end end
    for _, id in ipairs(controls) do if items[locale .. ":" .. id] then anchors = anchors + 1 end end
    for key in pairs(items) do
        local kind = key:match("^(%a+):")
        if kind == "event" or kind == "history" or kind == "journal" or kind == "unit" then drops = drops + 1 end
    end
    local result = found .. "/" .. #targets
    message("物品名 " .. result .. "，对照 " .. anchors .. "/8，拾取线索 " .. drops .. "。输入 /reload 保存。",
        "物品名稱 " .. result .. "，比對 " .. anchors .. "/8，拾取線索 " .. drops .. "。輸入 /reload 儲存。",
        "Loot observations: " .. drops .. ". Type /reload to save. Name checks require a Chinese game client.")
end
local function scan()
    if not supported or not ready then
        message("需要《无限》1.60.1.71542 和有效的核对文件。", "需要《永恆》1.60.1.71542 和有效的核對檔。",
            "Requires WoW Forever 1.60.1.71542 and valid probe data.")
        return
    end
    if running then return end
    if locked() then
        message("脱战后再输入 /flprobe。", "脫離戰鬥後再輸入 /flprobe。", "Type /flprobe again out of combat.")
        return
    end
    pcall(history)
    pcall(journal)
    if not missing[locale] then finish() return end
    message("正在向客户端核对物品名…", "正在向用戶端核對物品名稱…", "Checking item names…")
    running = true
    local queue = {}
    for _, id in ipairs(controls) do queue[#queue+1] = id end
    for _, id in ipairs(missing[locale]) do queue[#queue+1] = id end
    local i = 0
    local function step()
        if locked() then finish() return end
        i = i + 1
        local id = queue[i]
        if id then
            pending[id] = true
            local ok, found = pcall(nameFor, id)
            if ok and found then pending[id] = nil
            elseif C_Item and C_Item.RequestLoadItemDataByID then pcall(C_Item.RequestLoadItemDataByID, id) end
            C_Timer.After(0.15, step)
        else
            C_Timer.After(4, function()
                if not locked() then for key in pairs(pending) do pcall(nameFor, key) end end
                finish()
            end)
        end
    end
    step()
end
SLASH_FOREVERLENSPROBE1 = "/flprobe"
SlashCmdList.FOREVERLENSPROBE = scan

if not supported then return end
local frame = CreateFrame("Frame")
local function event(_, which, id, item, link, _groupSize, success, units)
    if which == "ADDON_LOADED" then
        if id == addon then restore() end
    elseif not ready then return
    elseif which == "ITEM_DATA_LOAD_RESULT" or which == "GET_ITEM_INFO_RECEIVED" then
        if running and readable(id, item) and pending[id] and item and not locked() and nameFor(id) then
            pending[id] = nil
        end
    elseif which == "ENCOUNTER_START" or which == "ENCOUNTER_END" or which == "BOSS_KILL" then
        if not readable(id) or id ~= encounter or not inDalaran() then return end
        local killed = which == "BOSS_KILL" or (which == "ENCOUNTER_END" and readable(success) and success == 1)
        observe((killed and "kill:" or "fight:") .. map .. ":" .. encounter)
        -- The creature attached to the encounter may differ from the like-named elite.
        if which == "ENCOUNTER_END" and readable(units) and type(units) == "table" then
            for _, unit in ipairs(units) do
                if readable(unit) and type(unit) == "table" and validID(unit.creatureID) then
                    observe("member:" .. map .. ":" .. encounter .. ":" .. unit.creatureID)
                end
            end
        end
    elseif which == "ENCOUNTER_LOOT_RECEIVED" then
        if readable(id, item, link) and id == encounter and inDalaran() and linkID(link) == item then
            drop("event", item)
        end
    elseif which == "LOOT_HISTORY_UPDATE_DROP" then
        if readable(id) and id == encounter and inDalaran() and not locked() then history() end
    elseif which == "LOOT_READY" or which == "LOOT_OPENED" then
        lootSlots()
    end
end
frame:SetScript("OnEvent", function(...) pcall(event, ...) end)
for _, key in ipairs({"ADDON_LOADED", "GET_ITEM_INFO_RECEIVED", "ITEM_DATA_LOAD_RESULT",
    "ENCOUNTER_START", "ENCOUNTER_END", "BOSS_KILL", "ENCOUNTER_LOOT_RECEIVED",
    "LOOT_HISTORY_UPDATE_DROP", "LOOT_READY", "LOOT_OPENED"}) do
    pcall(frame.RegisterEvent, frame, key)
end
