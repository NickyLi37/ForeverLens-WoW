-- The loot pane is a read-only catalogue. It looks up only the items on
-- screen and keeps the bundled names for offline use and for combat.
local F = ForeverLensCore
if not F or not F.active then return end
local T, K, ui, R = F.T, F.kit, F.ui, F.itemReader
local pane = {}
F.lootPane = pane
local size, columns = 20, 2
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
local gearInfo, stop, readItem, linker = R.gearInfo, R.stop, R.read, R.linker
pane.stop, pane.read, pane.language, pane.prepare = R.stop, R.read, R.language, R.prepare
local function share(b)
    if b.fold then
        ui.loot.mode, ui.loot.page = "other", 0
        F.draw()
        return
    end
    local id = b.itemID
    -- A shift-click writes into the box that has the keys. Any other click gives them back.
    if not F.call(IsShiftKeyDown) then K.release(); return end
    if not id or F.locked() then return end
    local insert, info = linker()
    if not insert then return end
    local ok, _, link = pcall(info, id)
    link = ok and F.plain(link)
    if type(link) == "string" and link:find("|Hitem:" .. id, 1, true) then pcall(insert, link) end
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
        b.crown = K.frame("Frame", b, 23, 0, 14, 14)
        b.crown:SetFrameLevel(b:GetFrameLevel()+4)
        K.round(b.crown, 0, 0, 14, 14, "panel")
        K.glyph(b.crown, "crown", 1, 1, 12, "gold")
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
-- Whether the player's own gear list waits for this drop, or for what it is exchanged for.
local function wanted(id, own)
    for _, list in ipairs(own and F.gearDrops[id] or {}) do
        if list == own then return true end
    end
    return false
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
-- The figure takes the room it needs, and the name has the rest of the row.
local function put(b, rate, lines)
    local wide = rate == "" and 0 or K.measure(rate, 15)+2
    K.put(b.caption, b, 41, lines > 1 and 1 or 0, wide == 0 and 246 or 241-wide, lines > 1 and 17 or 34)
    K.put(b.rate, b, 288-wide, 0, wide, 33)
    b.rate:SetText(rate)
end
-- The three tokens of a boss differ in one word, in most languages the last of a long name. Where
-- the row has no room for it, the second line says it.
local function tellApart(rows)
    local common, cut
    for _, b in ipairs(rows) do
        local name = b.caption:GetText()
        cut = cut or K.measure(name, 13) > b.caption:GetWidth()
        common = common or name
        while name:sub(1, #common) ~= common do common = common:sub(1, -2) end
    end
    -- Whole words only. Where names differ from the start, their beginning tells them apart.
    common = common and common:match("^.*%s")
    if not cut or not common or #rows < 2 then return end
    for _, b in ipairs(rows) do
        b.detail:SetText(sources.token .. "  ·  " .. b.caption:GetText():sub(#common+1))
    end
end
function pane.render(p, boss, locked)
    local list = boss.stock or F.loot and F.loot[boss.encounter]
    local origin = boss.origin or F.lootSource and F.lootSource[boss.encounter]
    local odds = F.odds and F.odds[boss.encounter]
    -- The line belongs to the figures. A boss without any has none.
    local rated = false
    for _, p in pairs(odds or {}) do rated = rated or p ~= false end
    p.method:SetText(rated and T("每次击杀的估算掉率","Estimates per kill") or "")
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
    -- Without the gear page a crown would point nowhere.
    local own = F.moduleEnabled("best") and F.player.own(F.gearLists)
    local tokens = {}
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
        b.crown:SetShown(wanted(id, own))
        if fold then
            b.icon:File(p.scroll)
            K.fill(b.icon.edge, "line")
            put(b, chance(odds, "recipe"), 1)
            K.say(b.caption, string.format(T("共享配方 %d 种","%d shared recipes"), p.recipes), "text")
            K.put(b.arrow, b, 49+K.measure(b.caption:GetText(), 13), 13, 10, 10)
            b.detail:SetText("")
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
            local rate = chance(odds, id, gear, source == "recipe" and p.recipes)
            put(b, rate, #parts > 0 and 2 or 1)
            -- The bar below the figure begins at 243.
            K.put(b.detail, b, 41, 18, rate == "" and 246 or 198, 14)
            K.say(b.detail, table.concat(parts, "  ·  "), source == "token" and "gold" or "muted")
            if source == "token" and name then tokens[#tokens+1] = b end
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
    tellApart(tokens)
    p.empty:SetShown(count == 0)
    local pages = math.ceil(count/size)
    p.position:SetText((page+1) .. " / " .. pages)
    for _, part in ipairs({p.prev, p.next, p.position}) do part:SetShown(pages > 1) end
    K.can(p.prev, page > 0)
    K.can(p.next, page+1 < pages)
end
