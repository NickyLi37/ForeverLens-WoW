-- The loot pane is a read-only catalogue. It looks up only the items on
-- screen and keeps the bundled names for offline use and for combat.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
local pane = {}
F.lootPane = pane
local size, columns = 20, 2
local rarity = {[0]="faint", "text", "green", "rare", "epic", "legend", "legend", "rare"}
local sources = {
    token=T("兑换凭证","Tier token"), chest=T("宝箱","Chest"),
    tribute=T("贡品","Tribute"), event=T("事件奖励","Event reward"),
    quest=T("任务物品","Quest item"), alliance=T("联盟任务","Alliance quest"),
    horde=T("部落任务","Horde quest"), hunter=T("猎人任务","Hunter quest"),
    hordeOnly=T("仅限部落","Horde only"),
    companion=T("随从","Companion"),
    hunterBook=T("猎人技能书","Hunter book"), shard=T("开门碎片","Key shard"),
    mount=T("坐骑","Mount"), blueprint=T("图纸","Blueprint"),
    recipe=T("配方","Recipe"), plan=T("配方","Recipe"), book=T("技能书","Skill book"),
    key=T("钥匙","Key"), other=T("其他物品","Other item"),
}
local kinds = {
    rare=T("稀有怪","Rare mob"), elite=T("精英怪","Elite mob"), chest=T("宝箱","Chest"), trash=T("小怪","Trash"),
    unconfirmed=T("首领待确认","Boss not confirmed"),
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
        -- The live zhCN client actually returns the English title of this
        -- formula. Requesting it again on every hover cannot translate it.
        local chinese = F.locale == "zhCN" or F.locale == "zhTW"
        local translated = id == 249523 and chinese and name and data and name == data[4]
        if translated then
            name = F.text(F.provisional[id])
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
    if not name then name = F.text(F.provisional[id]) end
    local icon = info and info.icon or data and data[1]
    local native = p.native and not p.waiting[id] and not p.denied[id]
    if id == 249523 and F.zh and (not info or info.translated) then native = false end
    if type(icon) == "string" then
        return name, icon, rarity[data[2]] or "text", native
    end
    return name, icon and icon > 0 and icon or 134400, rarity[data and data[2]] or "text", native
end
-- Shift-click puts the item link in the open chat box. On a client without
-- these calls, or with no chat box open, nothing happens.
local function linker()
    local insert = ChatFrameUtil and ChatFrameUtil.InsertLink or ChatEdit_InsertLink
    local info = C_Item and C_Item.GetItemInfo or GetItemInfo
    if type(info) == "function" and type(insert) == "function" then return insert, info end
end
local function share(b)
    if b.fold then
        ui.loot.mode, ui.loot.page = "other", 0
        F.draw()
        return
    end
    local id = b.itemID
    if not id or F.locked() or not F.call(IsShiftKeyDown) then return end
    local insert, info = linker()
    if not insert then return end
    local ok, _, link = pcall(info, id)
    link = ok and F.plain(link)
    if type(link) == "string" and link:find("|Hitem:" .. id, 1, true) then pcall(insert, link) end
end
-- Both catalogues share the same bounded request and hover behavior.
pane.read = readItem
function pane.language(p)
    local client = clientLocale()
    if p.locale ~= F.locale or p.client ~= client then
        p.locale, p.client, p.native = F.locale, client, client == F.locale
        p.cache, p.probe, p.denied, p.boss = {}, {}, {}, nil
    end
end
function pane.prepare(p)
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
function pane.create(parent)
    local p = K.frame("Frame", parent, 0, 0, 623, 444)
    ui.loot = p
    local inspect, loadDetails = pane.prepare(p)
    F.journalPortrait(p)
    p.title = K.elide(K.text(p, 76, 23, 300, 23, "", 16))
    p.filter = K.segment(p, 0, 8, 22, {T("全部","All"), T("装备","Gear"), T("其他","Other")}, function(i)
        local mode = i == 2 and "gear" or (i == 3 and "other" or nil)
        if p.mode == mode then return end
        p.mode, p.page = mode, 0
        F.draw()
    end)
    K.put(p.filter, p, 611-p.filter.width, 24)
    p.empty = K.text(p, 60, 180, 500, 40, T("还没有这个首领的掉落资料。","No loot listed for this boss yet."), 13, "muted", "CENTER", true)
    for i = 1, size do
        local b = K.button(p, 12+((i-1)%columns)*306, 68+math.floor((i-1)/columns)*34, 293, 34, "", share, nil, "plain")
        K.round(b, 0, 1, 293, 32, "surface", "BACKGROUND", .76)
        b.found = K.round(b, 0, 1, 293, 32, "pick", "BORDER")
        b.side = K.block(b, 0, 1, 2, 32, "accent", "ARTWORK")
        b.tipSide, b.loadDetails = "ANCHOR_LEFT", loadDetails
        b:SetScript("OnEnter", inspect)
        b.icon = K.icon(b, 5, 3, 28)
        K.put(b.caption, b, 41, 0, 190, 34)
        b.caption:SetJustifyH("LEFT")
        b.caption:SetWordWrap(false)
        K.font(b.caption, 13)
        K.elide(b.caption)
        b.detail = K.elide(K.text(b, 41, 18, 190, 14, "", 11, "muted"))
        b.rate = K.text(b, 234, 0, 54, 33, "", 15, "gold", "RIGHT")
        b.track = K.block(b, 243, 29, 45, 2, "line", "ARTWORK")
        b.portion = K.block(b, 243, 29, 45, 2, "gold", "OVERLAY")
        b.arrow = K.glyph(b, "next", 0, 13, 10, "faint")
        p.rows[i] = b
    end
    local function move(n)
        local target = p.page+n
        if target < 0 or target*size >= (p.total or 0) then return end
        p.page = target
        F.draw()
    end
    p.prev = K.iconButton(p, 519, 415, 22, "prev", function() move(-1) end, nil, "control")
    p.method = K.elide(K.text(p, 13, 415, 497, 22, "", 12, "muted"))
    p.position = K.text(p, 543, 415, 44, 22, "", 12, "secondary", "CENTER")
    p.next = K.iconButton(p, 589, 415, 22, "next", function() move(1) end, nil, "control")
    K.wheel(p, function(delta) move(delta) end)
    return p
end
-- The chance of one item, and nothing where it is not known. An item has its
-- own figure, the one that all gear of this boss shares, or an equal part of
-- the one for all shared recipes.
local function chance(odds, id, gear, recipes)
    if not odds then return "" end
    local p = odds[id]
    if p == nil and gear then p = odds.gear end
    if p == nil and recipes then p = odds.pattern end
    if not p then return "" end
    return (p < .95 or (p > 99 and p < 100)) and string.format("%.1f%%", p) or math.floor(p+.5) .. "%"
end
-- Who drops an item that no boss has. A creature without a verified name goes by its kind.
local function dealers(rows)
    local names, seen = {}, {}
    for _, row in ipairs(rows) do
        local name = row.name or kinds[row.kind]
        if not seen[name] then seen[name] = true; names[#names+1] = name end
    end
    return table.concat(names, T("、",", "))
end
function pane.render(p, boss, locked)
    local list = boss.stock or F.loot and F.loot[boss.encounter]
    local origin = boss.origin or F.lootSource and F.lootSource[boss.encounter]
    local odds = F.odds and F.odds[boss.encounter]
    local method = ""
    if odds and odds.uncertain then
        method = T("估算掉率 · 部分物品的记录不足或冲突，暂不标注几率","Estimates · Inconclusive rates omitted")
    elseif odds and odds.rolls and odds.rolls + odds.opened > 0 then
        method = string.format(T("估算掉率  ·  掷骰 %d 场  ·  拾取 %d 次","Estimates  ·  %d group rolls  ·  %d loots"), odds.rolls, odds.opened)
        if odds.rolls + odds.opened < 15 then method = method .. T("  ·  样本较少","  ·  Small sample") end
    elseif odds and odds.gear then
        method = T("每次击杀的估算掉率  ·  凭证按至少掉一件计算","Estimates per kill  ·  Chance of at least one token")
    end
    p.method:SetText(method)
    local found = ui.book.theirs and ui.book.theirs[boss] or ui.book.items
    if list ~= p.original or not p.gear then
        -- Partition once per encounter. The client may notify us once for
        -- every visible item. Never start requests for off-screen groups.
        p.original, p.gear, p.other, p.short, p.recipes = list, {}, {}, {}, 0
        for _, id in ipairs(list or {}) do
            local source = origin and origin[id]
            local data = F.items and F.items[id]
            if source ~= "recipe" and source ~= "plan" and source ~= "blueprint" and data and ((data[8] or 0) > 0 or source == "token") then
                p.gear[#p.gear+1] = id
            else p.other[#p.other+1] = id end
            if source == "recipe" then
                p.recipes = p.recipes+1
                if p.recipes == 1 then p.scroll = data and data[1] end
            else p.short[#p.short+1] = id end
        end
        -- One row stands for the long list of recipes that many bosses share. It goes last.
        if p.recipes >= 6 then p.short[#p.short+1] = -1 else p.short = list end
        p.mode, p.page, p.sought = nil, 0, nil
    end
    -- A search opens the page that holds the first item it found. The name of the boss
    -- opens the first page, even if one of the items carries it as well.
    if p.sought ~= found then
        p.sought, p.mode, p.page = found, nil, 0
        for i, id in ipairs(found and not ui.book.named[boss] and list or {}) do
            if found[id] then
                local folded = p.recipes >= 6 and origin and origin[id] == "recipe"
                if folded then p.mode = "other" end
                for n, other in ipairs(folded and p.other or p.short) do
                    if other == id then p.page = math.floor((n-1)/size) end
                end
                break
            end
        end
    end
    local filtered = #p.gear > 0 and #p.other > 0
    p.filter:SetShown(filtered)
    if filtered then
        K.choose(p.filter, p.mode == "gear" and 2 or (p.mode == "other" and 3 or 1))
        list = p.mode == "gear" and p.gear or p.mode == "other" and p.other or p.short
    end
    local count = list and #list or 0
    local page = math.max(0, math.min(p.page, math.ceil(count/size)-1))
    local offset = page*size
    pane.language(p)
    if p.boss ~= boss or p.pageShown ~= page or p.visibleList ~= list then
        stop(p)
        p.boss, p.pageShown, p.visibleList = boss, page, list
    end
    p.page, p.total = page, count
    F.paintPortrait(p, boss)
    p.title:SetText(boss.name)
    K.put(p.title, p, 76, 23, (filtered and 603-p.filter.width or 611)-76, 23)
    for i, b in ipairs(p.rows) do
        local id = list and list[offset+i]
        local fold = id == -1
        b.itemID, b.tip, b.inspect, b.fold = not fold and id or nil, nil, nil, fold
        b.origin, b.summary = nil, nil
        b.track:Hide()
        b.portion:Hide()
        b:SetShown(id ~= nil)
        local hit = id and found and found[id] or false
        b.found:SetShown(hit)
        b.side:SetShown(hit)
        b.arrow:SetShown(fold)
        if fold then
            b.icon:File(p.scroll)
            K.fill(b.icon.edge, "line")
            K.put(b.caption, b, 41, 0, 190, 34)
            K.say(b.caption, string.format(T("共享配方 %d 种","%d shared recipes"), p.recipes), "text")
            K.put(b.arrow, b, 49+K.measure(b.caption:GetText(), 13), 13, 10, 10)
            b.detail:SetText("")
            b.rate:SetText(chance(odds, "recipe"))
        elseif id then
            local data = F.items and F.items[id]
            local name, icon, tone, readable = readItem(p, id, data, locked)
            local source = origin and origin[id]
            if source == nil and data then source = data[7] end
            local from = boss.from and boss.from[id]
            local tag = from and dealers(from) or sources[source]
            local only = from and #from == 1 and from[1].name and kinds[from[1].kind]
            local level, slot = gearInfo(data, p.native)
            local text = name or (p.waiting[id] and itemLoading or itemMissing)
            b.tip = text .. "   #" .. id .. (only and ("   ·   " .. only) or "")
                .. (tag and ("   ·   " .. tag) or "")
                .. (slot and ("   ·   " .. slot) or "") .. (level and ("   ·   " .. level) or "")
            b.inspect = readable
            b.summary = true
            b.icon:File(icon)
            K.fill(b.icon.edge, name and tone or "line")
            K.say(b.caption, text, name and tone or "faint")
            local parts = {}
            if tag then parts[#parts+1] = tag end
            if slot then parts[#parts+1] = slot end
            local gear = data and (data[8] or 0) > 0
            if gear then parts[#parts+1] = tostring(data[8]) end
            local reach = boss.stock and 246 or 190
            K.put(b.caption, b, 41, #parts > 0 and 1 or 0, reach, #parts > 0 and 17 or 34)
            K.put(b.detail, b, 41, 18, reach, 14)
            K.say(b.detail, table.concat(parts, "  ·  "), source == "token" and "gold" or "muted")
            local rate = chance(odds, id, gear, source == "recipe" and p.recipes)
            b.rate:SetText(rate)
            local value = tonumber(rate:match("[%d%.]+") or "")
            if value and value > 0 then
                b.track:Show()
                b.portion:Show()
                b.portion:SetWidth(math.max(K.px(), 45*value/100))
            end
            b.origin = rate ~= "" and (T("估算","Est.") .. " " .. rate) or nil
            if boss.encounter == 3490 then
                b.origin = T("参与战斗后开启守望者的储物箱","Participants loot the Cache of the Wardens")
                    .. (b.origin and "  ·  " .. b.origin or "")
            end
        end
    end
    p.empty:SetShown(count == 0)
    local pages = math.ceil(count/size)
    p.position:SetText((page+1) .. " / " .. pages)
    for _, part in ipairs({p.prev, p.next, p.position}) do part:SetShown(pages > 1) end
    K.can(p.prev, page > 0)
    K.can(p.next, page+1 < pages)
end
