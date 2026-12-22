-- The loot pane is a read-only catalogue. It looks up only the items on
-- screen and keeps the bundled names for offline use and for combat.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
local pane = {}
F.lootPane = pane
local size, columns = 18, 2
local rarity = {[0]="faint", "text", "green", "power", "accent", "gold", "gold", "power"}
local sources = {
    token=T("兑换凭证","Tier token"), chest=T("宝箱","Chest"),
    tribute=T("贡品","Tribute"), event=T("事件奖励","Event reward"),
    quest=T("任务物品","Quest item"), alliance=T("联盟任务","Alliance quest"),
    horde=T("部落任务","Horde quest"), hunter=T("猎人任务","Hunter quest"),
    hordeOnly=T("仅限部落","Horde only"),
    hunterBook=T("猎人技能书","Hunter book"), shard=T("开门碎片","Key shard"),
    mount=T("坐骑","Mount"), blueprint=T("图纸","Blueprint"),
    recipe=T("配方","Recipe"), book=T("技能书","Skill book"),
    key=T("钥匙","Key"), other=T("其他物品","Other item"),
}
local itemLoading = T("正在读取物品名称…","Loading item name…")
local itemMissing = T("物品名称暂不可用","Item name unavailable")
local itemLevel = T("物品等级 ","iLvl ")
-- Loot.lua only loads column six for the selected language. A fallback UI
-- (e.g. enUS on an itIT client) must not mix in native labels or tooltips.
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
local function gearInfo(data, native)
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
pane.stop = stop
-- At most one timeout is active for the pane. A server that never sends a
-- reply cannot leave the list stuck in "loading" or trigger a polling loop.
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
        -- The item's name may already have been available while its
        -- tooltip was incomplete. Refresh even if the row did not change.
        K.forgetItem(id)
    end
    if p.scheduled then return end
    -- Some clients answer synchronously, or finish a whole page at once.
    -- Never re-enter the draw loop from inside a cache request.
    p.scheduled = true
    C_Timer.After(.05, function()
        p.scheduled = nil
        if p:IsVisible() then F.draw() end
    end)
end
local function requestItem(p, id, request)
    local now = GetTime()
    if now < (p.retry[id] or 0) then return end
    -- Keep cooldowns across page changes, including repeated opens of a
    -- failed page. Fast scrolling may request at most two pages per second.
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
local function readItem(p, id, data, locked)
    local info = p.cache[id]
    local api = C_Item
    local getName = api and (api.GetItemNameByID or api.GetItemInfo) or GetItemInfo
    if p.native and not locked and not info and getName and not p.checked[id] and GetTime() >= (p.probe[id] or 0) then
        -- Legacy GetItemInfo can start an implicit request. Do not probe
        -- an uncached item repeatedly when the wheel reverses direction.
        p.probe[id] = GetTime()+.4
        local ready = true
        if api and api.IsItemDataCachedByID then ready = F.call(api.IsItemDataCachedByID, id) end
        p.checked[id] = true
        -- Hover and paging reset checked, but must not undo an unreadable
        -- cache probe until we can safely ask the client again.
        p.denied[id] = ready == nil or nil
        local name = ready == true and F.text(F.call(getName, id))
        -- A partially populated cache can contain a bracketed English name
        -- or an obsolete label for a reused item ID. Never cache either.
        if name and (F.locale == "zhCN" or F.locale == "zhTW") and
            (name:match("^%[.*%]$") or (data and name == data[4]) or
             name == RETRIEVING_ITEM_INFO or
             (id == 22345 and (name == "重生圖騰" or name == "重生图腾"))) then name = nil end
        if name then
            local icon = F.number(F.call(api and api.GetItemIconByID or GetItemIcon, id))
            if icon == 0 or icon == 134400 then icon = nil end
            info = {name=name, icon=icon}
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
    local icon = info and info.icon or data and data[1]
    return name, icon and icon > 0 and icon or 134400, rarity[data and data[2]] or "text",
        p.native and not p.waiting[id] and not p.denied[id]
end
-- Shift-click puts the item link in the open chat box. On a client without
-- these calls, or with no chat box open, nothing happens.
local function linker()
    local insert = ChatFrameUtil and ChatFrameUtil.InsertLink or ChatEdit_InsertLink
    local info = C_Item and C_Item.GetItemInfo or GetItemInfo
    if type(info) == "function" and type(insert) == "function" then return insert, info end
end
local function share(b)
    local id = b.itemID
    if not id or F.locked() or not F.call(IsShiftKeyDown) then return end
    local insert, info = linker()
    if not insert then return end
    local ok, _, link = pcall(info, id)
    link = ok and F.plain(link)
    if type(link) == "string" and link:find("|Hitem:" .. id, 1, true) then pcall(insert, link) end
end
function pane.create(parent)
    local p = K.frame("Frame", parent, 0, 0, 623, 422)
    ui.loot = p
    p.rows, p.cache, p.retry, p.probe, p.denied, p.waiting, p.checked = {}, {}, {}, {}, {}, {}, {}
    p.page = 0
    p:SetScript("OnEvent", loaded)
    p:SetScript("OnHide", stop)
    p.title = K.elide(K.text(p, 12, 8, 300, 22, "", 15))
    p.count = K.text(p, 12, 8, 120, 22, "", 12, "faint")
    p.filter = K.segment(p, 0, 8, 22, {T("全部","All"), T("装备","Gear"), T("其他","Other")}, function(i)
        local mode = i == 2 and "gear" or (i == 3 and "other" or nil)
        if p.mode == mode then return end
        p.mode, p.page = mode, 0
        F.draw()
    end)
    K.put(p.filter, p, 611-p.filter.width, 8)
    p.empty = K.text(p, 60, 140, 500, 60, T("该首领的掉落尚未核实。","Loot for this boss is unverified."), 13, "muted", "CENTER", true)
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
    for i = 1, size do
        local b = K.button(p, 12+((i-1)%columns)*306, 40+math.floor((i-1)/columns)*36, 293, 36, "", share, nil, "plain")
        b.tipSide, b.loadDetails = "ANCHOR_LEFT", loadDetails
        b:SetScript("OnEnter", inspect)
        b.icon = K.icon(b, 4, 4, 28)
        K.put(b.caption, b, 40, 0, 190, 36)
        b.caption:SetJustifyH("LEFT")
        b.caption:SetWordWrap(true)
        K.font(b.caption, 13)
        K.elide(b.caption)
        b.detail = K.elide(K.text(b, 40, 19, 190, 15, "", 12, "muted"))
        b.grade = K.text(b, 222, 0, 67, 36, "", 12, "muted", "RIGHT")
        p.rows[i] = b
    end
    local function move(n)
        local target = p.page+n
        if target < 0 or target*size >= (p.total or 0) then return end
        p.page = target
        F.draw()
    end
    p.position = K.text(p, 12, 372, 300, 22, "", 12, "faint")
    p.prev = K.iconButton(p, 567, 372, 22, "prev", function() move(-1) end, T("上一页","Previous page"), "control")
    p.next = K.iconButton(p, 589, 372, 22, "next", function() move(1) end, T("下一页","Next page"), "control")
    K.wheel(p, function(delta) move(delta) end)
    return p
end
function pane.render(p, boss, locked)
    local list = F.loot and F.loot[boss.encounter]
    local origin = F.lootSource and F.lootSource[boss.encounter]
    if list ~= p.original or not p.gear then
        -- Partition once per encounter. The client may notify us once for
        -- every visible item. Never start requests for off-screen groups.
        p.original, p.gear, p.other = list, {}, {}
        for _, id in ipairs(list or {}) do
            local source = origin and origin[id]
            local data = F.items and F.items[id]
            if source ~= "recipe" and source ~= "blueprint" and data and ((data[8] or 0) > 0 or source == "token") then
                p.gear[#p.gear+1] = id
            else p.other[#p.other+1] = id end
        end
        p.mode, p.page = nil, 0
    end
    local filtered = #p.gear > 0 and #p.other > 0
    p.filter:SetShown(filtered)
    if filtered then
        K.choose(p.filter, p.mode == "gear" and 2 or (p.mode == "other" and 3 or 1))
        list = p.mode == "gear" and p.gear or p.mode == "other" and p.other or list
    end
    local count = list and #list or 0
    local page = math.max(0, math.min(p.page, math.ceil(count/size)-1))
    local offset = page*size
    local client = clientLocale()
    if p.locale ~= F.locale or p.client ~= client then
        p.locale, p.client, p.native = F.locale, client, client == F.locale
        p.cache, p.probe, p.denied, p.boss = {}, {}, {}, nil
    end
    if p.boss ~= boss or p.pageShown ~= page or p.visibleList ~= list then
        stop(p)
        p.boss, p.pageShown, p.visibleList = boss, page, list
    end
    p.page, p.total = page, count
    -- The name gives way to the count beside it and to the filter on the right.
    local total = count > 0 and string.format(T("%d 件","Items: %d"), count) or ""
    local wide = K.measure(total, 12)+2
    local span = math.min(K.measure(boss.name, 15)+4, (filtered and 603-p.filter.width or 611)-20-wide)
    K.put(p.title, p, 12, 8, span, 22)
    p.title:SetText(boss.name)
    K.put(p.count, p, 20+span, 8, wide, 22)
    p.count:SetText(total)
    for i, b in ipairs(p.rows) do
        local id = list and list[offset+i]
        b.itemID, b.tip, b.inspect = id, nil, nil
        b:SetShown(id ~= nil)
        if id then
            local data = F.items and F.items[id]
            local name, icon, tone, inspect = readItem(p, id, data, locked)
            local source = origin and origin[id]
            if source == nil and data then source = data[7] end
            local tag = sources[source]
            local level, slot = gearInfo(data, p.native)
            local text = name or (p.waiting[id] and itemLoading or itemMissing)
            b.tip = text .. "   #" .. id .. (tag and ("   ·   " .. tag) or "")
                .. (slot and ("   ·   " .. slot) or "") .. (level and ("   ·   " .. level) or "")
            b.inspect = inspect
            b.icon:File(icon)
            K.fill(b.icon.edge, name and tone or "line")
            K.say(b.caption, text, name and tone or "faint")
            local right = level or ""
            local span = right ~= "" and K.measure(right, 12)+2 or 0
            local room = 249-(span > 0 and span+8 or 0)
            local extra = tag and slot and (tag .. "  ·  " .. slot) or tag or slot
            -- A long name takes both lines. Its slot and source stay in the tooltip.
            if extra and K.measure(text, 13) > room-4 then extra = nil end
            K.put(b.caption, b, 40, extra and 2 or 0, room, extra and 17 or 36)
            b.detail:SetShown(extra ~= nil)
            if extra then
                K.put(b.detail, b, 40, 19, room, 15)
                K.say(b.detail, extra, source == "token" and "gold" or "muted")
            end
            K.put(b.grade, b, 289-span, 0, span, 36)
            b.grade:SetText(right)
        end
    end
    p.empty:SetShown(count == 0)
    p.position:SetText(count > size and ((offset+1) .. "–" .. math.min(offset+size, count) .. " / " .. count) or "")
    p.prev:SetShown(count > size)
    p.next:SetShown(count > size)
    K.can(p.prev, page > 0)
    K.can(p.next, offset+size < count)
    -- Only promise the chat link on a client that can make one.
    K.status(linker() and T("悬停看游戏内的物品提示 · 按住 Shift 点击可发到聊天框","Hover for the game's item tooltip · Shift-click to link in chat")
        or T("悬停看游戏内的物品提示","Hover for the game's item tooltip"),
        T("掉落表来自内置图鉴，不代表这一次实际掉了什么","A catalogue of possible drops, not what dropped this time"))
end
