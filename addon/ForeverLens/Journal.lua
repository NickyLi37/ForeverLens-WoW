-- Loot and guides share one page: the same instance header and boss list,
-- with a pane on the right that depends on which tab opened it.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
local page, book = {}, {query="", offset=0, matches={}}
F.pages.loot, F.pages.guide = page, page
ui.book = book
local visible = 15

-- Search the localized guide as well as both sets of boss aliases and
-- historical encounter IDs. Build once on demand, never query the game.
local tokens
local function search()
    local key = book.query:gsub("^#", "")
    book.matches, book.offset = {}, 0
    if key == "" then return end
    if not tokens then
        tokens = {}
        for _, zone in ipairs(F.guideZones) do
            for _, boss in ipairs(zone.guide) do tokens[boss] = F.nameKey(boss.name .. "|" .. zone.name) end
        end
        for name, boss in pairs(F.named) do
            if tokens[boss] then tokens[boss] = tokens[boss] .. "\n" .. name end
        end
        for id, boss in pairs(F.encounters) do
            if tokens[boss] then tokens[boss] = tokens[boss] .. "\n" .. id end
        end
    end
    local first = F.encounters[tonumber(key)] or F.named[key]
    if first and tokens[first] then book.matches[1] = first else first = nil end
    for _, zone in ipairs(F.guideZones) do
        for _, boss in ipairs(zone.guide) do
            if boss ~= first and tokens[boss]:find(key, 1, true) then book.matches[#book.matches+1] = boss end
        end
    end
end
local function choose(boss)
    if not boss or not boss.guide then return end
    book.boss, book.zone = boss, boss.zone
    F.draw()
end
-- Coming from a report, start on the boss that was just fought.
function F.browse(view, boss, zone)
    F.closeMenu()
    local fresh = boss or zone
    if boss and boss.guide then book.boss, book.zone = boss, boss.zone
    elseif zone and zone.guide then book.zone, book.boss = zone, zone.guide[1]
    elseif ui.view == "report" or not book.boss then
        local now = F.bossFor(F.current)
        local place = now and now.guide and now.zone or F.instFor(F.current)
        if now and now.guide then book.boss, book.zone = now, place
        elseif place and place.guide and place ~= book.zone then book.zone, book.boss = place, place.guide[1]
        elseif not book.boss then book.zone, book.boss = F.raids[1], F.raids[1].guide[1] end
    end
    if fresh and page.frame then page.frame.search.search:SetText("") end
    book.reveal = true
    ui.view = view
    F.draw()
end
function F.openJournal(view, boss, zone)
    F.build()
    ui.root:Show()
    F.hideGlance()
    F.browse(view, boss, zone)
end
function F.openGuide(query, directory)
    local key = F.nameKey(query or ""):gsub("^#", "")
    local boss
    if key ~= "" then
        boss = F.encounters[tonumber(key)] or F.named[key]
        if not boss or not boss.guide then
            boss = nil
            F.say(T("未找到首领，请从副本目录选择。","Unknown boss. Choose from the instance list."))
        end
    elseif not directory then boss = F.bossFor(F.current) end
    F.openJournal("guide", boss)
end

local function frame(tex, zone)
    local ratio = 86/28
    local span = math.min(1, zone.aspect/ratio)
    local top = (1-span)*zone.y
    local inset = (1-math.min(1, ratio/zone.aspect))*.5
    tex:SetTexture(zone.texture)
    tex:SetTexCoord(inset, 1-inset, top, top+span)
end
function page.create(stage)
    local j = K.frame("Frame", stage, 0, 0, K.width, K.stage)
    ui.journal = j
    j.art = K.panel(j, 12, 7, 88, 30, nil, "line")
    j.scene = K.block(j.art, 1, 1, 86, 28, nil, "BACKGROUND")
    j.name = K.elide(K.text(j, 110, 5, 180, 18, "", 15))
    j.sub = K.text(j, 110, 24, 180, 15, "", 12, "muted")
    j.search = K.search(j, K.width-12, 11, 150, 22, T("搜索首领或编号","Search bosses or IDs"), function()
        book.query = j.search.query
        search()
        if ui.view == "loot" or ui.view == "guide" then F.draw() end
    end, function()
        if #book.matches == 1 then choose(book.matches[1]) end
    end)
    -- Raid shortcuts when their names fit. Otherwise one list holds every instance.
    local more = T("地下城","Dungeons")
    local total = K.measure(more, 12)+34
    for _, raid in ipairs(F.raids) do total = total+K.measure(raid.name, 12)+20 end
    local edge = K.width-20-j.search.wide
    local compact = total > edge-330
    local label = compact and T("切换副本","Instances") or more
    local w = K.measure(label, 12)+30
    local x = edge-w
    j.zones = K.button(j, x, 11, w, 22, label, function() F.toggleMenu("zones") end, nil, "control")
    K.put(j.zones.caption, j.zones, 8, 0, w-26, 22)
    j.zones.caption:SetJustifyH("LEFT")
    j.zones.glyph = K.glyph(j.zones, "caret", w-18, 5, 12, "muted")
    j.raids = {}
    if not compact then
        for i = #F.raids, 1, -1 do
            local raid = F.raids[i]
            w = K.measure(raid.name, 12)+16
            x = x-w-4
            local b = K.button(j, x, 11, w, 22, raid.name, function() F.browse(ui.view, nil, raid) end, nil, "control")
            b.zone = raid
            j.raids[#j.raids+1] = b
        end
    end
    j.room = x-122
    K.line(j, 0, 44, K.width)
    K.line(j, 196, 45, K.stage-45, true)
    -- The rows listen too, so the list scrolls whichever frame the client hands the wheel to.
    local function scroll(delta)
        local target = K.clamp(book.offset+delta*3, visible, book.total or 0)
        if target == book.offset then return end
        book.offset = target
        F.draw()
    end
    j.list = K.frame("Frame", j, 0, 45, 196, K.stage-45)
    K.wheel(j.list, scroll)
    j.rows = {}
    for i = 1, visible do
        local b = K.button(j, 0, 46+(i-1)*28, 192, 28, "", function(self) choose(self.boss) end, nil, "plain")
        b.chosen = K.block(b, 0, 0, 192, 28, "surface")
        b.side = K.block(b, 0, 0, 2, 28, "accent", "ARTWORK")
        b.face = K.icon(b, 10, 4, 20)
        K.put(b.caption, b, 38, 0, 120, 28)
        b.caption:SetJustifyH("LEFT")
        K.elide(b.caption)
        b.count = K.text(b, 158, 0, 28, 28, "", 12, "faint", "RIGHT")
        K.wheel(b, scroll)
        j.rows[i] = b
    end
    j.thumb = K.thumb(j, 192, 46, visible*28)
    j.none = K.text(j, 12, 60, 172, 130, T("没有匹配的首领。试试英文名或编号，或清除搜索查看全部副本。",
        "No matching bosses. Try an alias or ID, or clear the search to see every instance."), 12, "muted", "LEFT", true)
    j.body = K.frame("Frame", j, 197, 45, 623, K.stage-45)
    return j
end
function page.hide(j)
    if F.lootPane.frame then F.lootPane.stop(F.lootPane.frame) end
    -- A search belongs to one visit. Coming back starts from the whole list.
    if book.query ~= "" then j.search.search:SetText("") end
    j.search.search:ClearFocus()
end
function page.render(j, locked)
    local view, boss, zone = ui.view, book.boss, book.zone
    frame(j.scene, zone)
    K.put(j.name, j, 110, 5, j.room, 18)
    j.name:SetText(zone.name)
    K.put(j.sub, j, 110, 24, j.room, 15)
    j.sub:SetText((zone.raid and T("团本","Raids") or T("地下城","Dungeons")) .. "  ·  "
        .. string.format(T("%d 个首领","Bosses: %d"), #zone.guide))
    for _, b in ipairs(j.raids) do
        local on = b.zone == zone
        K.ink(b.caption, on and "text" or "muted")
        K.edgeInk(b, on and "accent" or "line")
    end
    K.tint(j.zones.glyph, ui.menu == "zones" and "accent" or "muted")
    local filtered = book.query ~= "" and book.query ~= "#"
    local list = filtered and book.matches or zone.guide
    if book.reveal then
        book.reveal = nil
        for i, item in ipairs(list) do
            if item == boss then
                if i <= book.offset then book.offset = i-1 elseif i > book.offset+visible then book.offset = i-visible end
            end
        end
    end
    book.offset, book.total = K.clamp(book.offset, visible, #list), #list
    for i, b in ipairs(j.rows) do
        local item = list[book.offset+i]
        b.boss = item
        b:SetShown(item ~= nil)
        if item then
            local on = item == boss
            b.chosen:SetShown(on)
            b.side:SetShown(on)
            b.face:Boss(item)
            local drops = view == "loot" and not filtered and F.loot and F.loot[item.encounter]
            local wide = not drops or K.measure(item.name, 12) > 118
            K.put(b.caption, b, 38, 0, wide and 150 or 120, 28)
            K.say(b.caption, item.name, on and "text" or "secondary")
            b.count:SetText(not wide and tostring(#drops) or "")
            b.tip = item.name .. (filtered and ("  ·  " .. item.zone.name) or "")
                .. (item.encounter == 3488 and T("  ·  隐藏","  ·  Secret") or "") .. "   #" .. item.encounter
        end
    end
    K.slide(j.thumb, book.offset, visible, #list)
    j.none:SetShown(filtered and #list == 0)
    local pane = view == "loot" and F.lootPane or F.guidePane
    local other = view == "loot" and F.guidePane or F.lootPane
    if other.frame and other.frame:IsShown() then other.frame:SetShown(false) end
    if not pane.frame then pane.frame = pane.create(j.body) end
    pane.frame:SetShown(true)
    pane.render(pane.frame, boss, locked)
end

-- Every instance with a guide, raids first.
local zones = {}
F.menus.zones = zones
function zones.create(root)
    local rows = math.ceil(#F.guideZones/2)
    local box = K.popover(root, K.width-670, 66, 500, rows*22+16, F.closeMenu)
    ui.zones = box
    box.items = {}
    for i, zone in ipairs(F.guideZones) do
        local b = K.button(box, i > rows and 252 or 8, 8+((i-1)%rows)*22, 240, 22, zone.name, function()
            F.browse(ui.view, nil, zone)
        end, nil, "plain")
        K.put(b.caption, b, 8, 0, 224, 22)
        b.caption:SetJustifyH("LEFT")
        K.elide(b.caption)
        b.zone = zone
        box.items[i] = b
    end
    return box
end
function zones.render(box)
    for _, b in ipairs(box.items) do K.ink(b.caption, b.zone == book.zone and "accent" or "text") end
end
