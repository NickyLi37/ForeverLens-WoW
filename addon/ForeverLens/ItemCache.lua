-- Shared bounded item cache and hover reader used by both ForeverLens_Journal
-- and ForeverLens_BiS. Keeps each sub-addon independently disableable.
local _, F = ...
if not F.active then return end
local T, K = F.T, F.kit
local reader = {}
F.itemReader = reader
local size = 20
local rarity = {[0]="faint", "text", "green", "rare", "epic", "legend", "legend", "rare"}
local itemLevel = T("物品等级 ","iLvl ")
local catalogLocale = F.locale

local function clientLocale()
    local code = F.text(F.call(GetLocale))
    return code == "enGB" and "enUS" or code
end

-- InventoryType values are stable across client languages. Use the game's
-- own slot names, avoiding invented labels on clients without these globals.
local inventorySlots = {
    "HEAD","NECK","SHOULDER","BODY","CHEST","WAIST","LEGS","FEET","WRIST","HAND",
    "FINGER","TRINKET","WEAPON","SHIELD","RANGED","CLOAK","2HWEAPON",
    [19]="TABARD",[20]="ROBE",[21]="WEAPONMAINHAND",[22]="WEAPONOFFHAND",
    [23]="HOLDABLE",[25]="THROWN",[26]="RANGEDRIGHT",[28]="RELIC",
}
function reader.gearInfo(data, native)
    local level = data and F.number(data[8])
    if not level or level <= 0 then return end
    local slot = native and inventorySlots[data[9]] or nil
    local name = slot and F.text(_G["INVTYPE_" .. slot])
    if not name and slot == "ROBE" then name = F.text(INVTYPE_CHEST) end
    if not name and slot == "RANGEDRIGHT" then name = F.text(INVTYPE_RANGED) end
    return itemLevel .. level, name
end

local function unlisten(p)
    if p.listening then
        p:UnregisterEvent("ITEM_DATA_LOAD_RESULT")
        p.listening = nil
    end
end
local function stop(p)
    unlisten(p)
    p.boss, p.waiting, p.checked = nil, {}, {}
end
reader.stop = stop

local function expireItems(p)
    p.timer = nil
    local now, deadline, changed = GetTime()
    for id, expires in pairs(p.waiting) do
        if now >= expires then
            p.waiting[id], changed = nil, true
        else deadline = math.min(deadline or expires, expires) end
    end
    if deadline then
        p.timer = true
        C_Timer.After(math.max(.05, deadline-now), function() expireItems(p) end)
    else unlisten(p) end
    if changed and p:IsVisible() then F.draw() end
end

local function loaded(p, _, id, success)
    id = F.number(id)
    if not id or not p.waiting[id] then return end
    p.waiting[id] = nil
    if not next(p.waiting) then unlisten(p) end
    if F.plain(success) == true then
        p.checked[id], p.probe[id] = nil, nil
        K.forgetItem(id)
    end
    if p.scheduled then return end
    p.scheduled = true
    C_Timer.After(.05, function()
        p.scheduled = nil
        if p:IsVisible() then F.draw() end
    end)
end

local function requestItem(p, id, request)
    local now = GetTime()
    if now < (p.retry[id] or 0) then return end
    if not p.window or now-p.window >= 1 then p.window, p.sent = now, 0 end
    if p.sent >= 2*size then return end
    p.retry[id], p.sent = now+5, p.sent+1
    if not p.listening then p.listening = pcall(p.RegisterEvent, p, "ITEM_DATA_LOAD_RESULT") end
    if not p.listening then return end
    p.waiting[id] = now+4
    if not pcall(request, id) then
        p.waiting[id] = nil
        if not next(p.waiting) then unlisten(p) end
    elseif p.waiting[id] and not p.timer then
        p.timer = true
        C_Timer.After(4, function() expireItems(p) end)
    end
end

function reader.read(p, id, data, locked)
    local info = p.cache[id]
    local api = C_Item
    local getName = api and (api.GetItemNameByID or api.GetItemInfo) or GetItemInfo
    if p.native and not locked and not info and getName and not p.checked[id] and GetTime() >= (p.probe[id] or 0) then
        p.probe[id] = GetTime()+.4
        local ready = true
        if api and api.IsItemDataCachedByID then ready = F.call(api.IsItemDataCachedByID, id) end
        p.checked[id] = true
        p.denied[id] = ready == nil or nil
        local name = ready == true and F.text(F.call(getName, id))
        local chinese = F.locale == "zhCN" or F.locale == "zhTW"
        local translated = id == 249523 and chinese and name and data and name == data[4]
        if translated then
            name = F.provisional and F.text(F.provisional[id])
        elseif name and chinese and
            (name:match("^%[.*%]$") or (data and name == data[4]) or
             name == RETRIEVING_ITEM_INFO or
             (id == 22345 and (name == "重生圖騰" or name == "重生图腾"))) then name = nil end
        if name then
            local icon = F.number(F.call(api and api.GetItemIconByID or GetItemIcon, id))
            if icon == 0 or icon == 134400 then icon = nil end
            info = {name=name, icon=icon, translated=translated}
            p.cache[id] = info
        elseif ready ~= nil and api and api.RequestLoadItemDataByID then
            requestItem(p, id, api.RequestLoadItemDataByID)
        end
    end
    local name = info and info.name
    if not name and data then
        if F.locale == "zhCN" then name = F.text(data[3])
        elseif F.locale == "enUS" then name = F.text(data[4])
        elseif F.locale == "zhTW" then name = F.text(data[5])
        elseif F.locale == catalogLocale then name = F.text(data[6]) end
    end
    if not name and F.provisional then name = F.text(F.provisional[id]) end
    local icon = info and info.icon or data and data[1]
    local native = p.native and not p.waiting[id] and not p.denied[id]
    if id == 249523 and F.zh and (not info or info.translated) then native = false end
    if type(icon) == "string" then
        return name, icon, rarity[data[2]] or "text", native
    end
    return name, icon and icon > 0 and icon or 134400, rarity[data and data[2]] or "text", native
end

function reader.linker()
    local insert = ChatFrameUtil and ChatFrameUtil.InsertLink or ChatEdit_InsertLink
    local info = C_Item and C_Item.GetItemInfo or GetItemInfo
    if type(info) == "function" and type(insert) == "function" then return insert, info end
end

function reader.language(p)
    local client = clientLocale()
    if p.locale ~= F.locale or p.client ~= client then
        p.locale, p.client, p.native = F.locale, client, client == F.locale
        p.cache, p.probe, p.denied, p.boss = {}, {}, {}, nil
    end
end

function reader.prepare(p)
    p.rows, p.cache, p.retry, p.probe, p.denied, p.waiting, p.checked = {}, {}, {}, {}, {}, {}, {}
    p.page = 0
    p:SetScript("OnEvent", loaded)
    p:SetScript("OnHide", stop)
    local function inspect(b)
        if p.locale ~= F.locale or p.client ~= clientLocale() then F.draw() end
        local id = b.itemID
        if p.native and id and not p.cache[id] and not p.waiting[id] and not F.locked()
            and GetTime() >= (p.hoverAt or 0) then
            p.hoverAt = GetTime()+.4
            p.checked[id] = nil
            F.draw()
        end
        K.enter(b)
    end
    local function loadDetails(b)
        local request = C_Item and C_Item.RequestLoadItemDataByID
        if request and not p.waiting[b.itemID] and not F.locked() then
            requestItem(p, b.itemID, request)
            if p.waiting[b.itemID] then b.inspect = nil end
        end
    end
    return inspect, loadDetails
end
