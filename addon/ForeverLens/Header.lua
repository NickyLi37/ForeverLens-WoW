-- The head of a fight: who it was, how it ended, the way to the other fights, and the tabs.
-- The report and the mana page share it, so nothing moves when the page below changes.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
local head = {}
F.head = head
-- The mana page is a page of its own and reads no meter, so its tab is not in F.tabs.
local tabTop, tabTall, nameX = 74, 30, 74

local function step(delta)
    if F.locked() or F.demo or not F.index then return end
    F.closeMenu()
    F.select(F.index+delta)
end
function head.reload()
    if F.locked() or F.demo then return end
    F.syncLog(false, false, true)
    F.refresh(true)
end
local function switch(key)
    F.closeMenu()
    if F.tab ~= key then
        F.tab = key
        F.resetPages()
    end
    if ui.view ~= "report" then F.show("report") else F.draw() end
end
local function tabButton(p, label, action, lead)
    local b = K.button(p, 0, tabTop, 10, tabTall, label, action, nil, "plain")
    b.caption:SetJustifyH("LEFT")
    b.line = K.block(b, 0, tabTall-2, 10, 2, "accent", "ARTWORK")
    b.lead, b.words = lead or 0, K.measure(label, 12)
    return b
end
function head.create(root)
    local wide = K.width+32
    local p = K.frame("Frame", root, K.rail, 0, wide, tabTop+tabTall)
    p.scene = K.band(p, 200, 0, 490, 74, .85)
    p.face = K.icon(p, 16, 12, 46)
    p.name = K.elide(K.text(p, nameX, 10, 200, 26, "", 19))
    p.badge = K.pill(p, 0, 13, 20)
    p.flag = K.pill(p, 0, 13, 20, true)
    p.sub = K.elide(K.text(p, nameX, 37, 400, 18, "", 12, "secondary"))
    p.spirits = K.link(p, 0, 36, 22, T("荒野之灵","Wild Spirits"), function()
        F.pages.spirits.open(false)
    end)
    -- Newest fight at the right end, as time runs.
    local all = T("全部场次","All fights")
    local w = K.measure(all, 12)+28
    local x = wide-16-w
    p.all = K.button(p, x, 40, w, 22, all, function() F.show("evening") end, nil, "field")
    K.put(p.all.caption, p.all, 8, 0, w-26, 22)
    p.all.caption:SetJustifyH("LEFT")
    K.glyph(p.all, "next", w-17, 6, 10, "muted")
    local span = K.measure(string.format(T("第 %d / %d 场","Fight %d / %d"), 88, 88), 12)+8
    p.newer = K.iconButton(p, x-26, 40, 22, "next", function() step(-1) end, T("较新的战斗","Newer fight"))
    p.count = K.text(p, x-26-span, 40, span, 22, "", 12, "secondary", "CENTER")
    p.older = K.iconButton(p, x-48-span, 40, 22, "prev", function() step(1) end, T("较早的战斗","Older fight"))
    p.reload = K.iconButton(p, x-76-span, 40, 22, "refresh", head.reload, T("刷新统计","Refresh"))
    p.paged, p.single = x-76-span, x-26
    p.tabs, p.row = {}, {}
    for _, key in ipairs(F.tabs) do
        local b = tabButton(p, K.tabLabel(key), function() switch(key) end)
        p.tabs[key], p.row[#p.row+1] = b, b
    end
    p.tabs.Deaths.count = K.text(p.tabs.Deaths, 0, 0, 30, tabTall, "", 12, "red")
    p.mana = tabButton(p, T("回蓝","Mana"), F.personalMana.openReport, 18)
    p.mana.drop = K.glyph(p.mana, "mana", 0, 8, 14, "faint")
    p.row[#p.row+1] = p.mana
    local function variant(tab, other)
        local box = K.segment(p, 0, tabTop+4, 22, {F.metric[tab].label, F.metric[other].label}, function(i)
            local value = i == 2 and other or nil
            if ui.variant[tab] == value then return end
            ui.variant[tab] = value
            F.resetPages()
            F.draw()
        end)
        K.put(box, p, wide-16-box.width, tabTop+4)
        return box
    end
    p.variants = {HealingDone=variant("HealingDone", "Absorbs"), DamageTaken=variant("DamageTaken", "AvoidableDamageTaken")}
    -- Long titles share out what the widest pair of choices and the death count leave.
    local words = K.measure("40", 12)+5
    for _, b in ipairs(p.row) do words = words+b.lead+b.words+4 end
    local pair = math.max(p.variants.HealingDone.width, p.variants.DamageTaken.width)
    p.pad = math.max(5, math.min(10, math.floor((wide-22-pair-12-words)/#p.row/2)))
    p.rule = K.line(p, 0, tabTop+tabTall-1, wide, false, "hair", "ARTWORK")
    return p
end
-- Without numbers only the page that says why and the mana page are left.
local function place(p, ready, extra)
    if p.extra == extra and p.ready == ready then return end
    p.extra, p.ready = extra, ready
    local x = 16-p.pad
    for _, b in ipairs(p.row) do
        local shown = ready or b == p.mana or b == p.tabs.Overview
        local more = b == p.tabs.Deaths and extra or 0
        b:SetShown(shown)
        local w = 2*p.pad+b.lead+b.words+2+more
        K.put(b, p, x, tabTop)
        K.resize(b, w, tabTall)
        K.put(b.caption, b, p.pad+b.lead, 0, b.words+2, tabTall)
        K.put(b.line, b, p.pad, tabTall-2, w-2*p.pad, 2)
        if b.count then K.put(b.count, b, p.pad+b.words+5, 0, math.max(1, more), tabTall) end
        if b.drop then K.put(b.drop, b, p.pad, 8) end
        if shown then x = x+w+2 end
    end
end
-- Zone, size, length, the time of day it was seen, and which attempt of the evening it is.
local function facts(s, zone)
    local parts = {}
    if zone then parts[1] = zone.name end
    if s.size then parts[#parts+1] = string.format(T("%d 人","%d-player"), s.size) end
    parts[#parts+1] = string.format(T("用时 %s","Length %s"), F.time(s.duration))
    local clock = s.clock or s.id and F.seen[s.id]
    if clock then parts[#parts+1] = clock end
    local attempt = F.pulls.attempt(s.pull)
    if attempt then parts[#parts+1] = string.format(T("第 %d 次","Attempt %d"), attempt) end
    return table.concat(parts, "  ·  ")
end
function head.render(p, locked)
    local s = F.current
    local zone, ready, demo = F.instFor(s), s.stats and true or false, F.demo and true or false
    local result, tone = F.outcome(s)
    p.face:Boss(F.bossFor(s), s)
    K.fill(p.face.edge, "line")
    K.paintScene(p.scene, zone)
    -- The pager leaves the header when there is nothing to page through.
    local paged = not demo and #F.history > 1
    local edge = demo and K.width+16 or paged and p.paged or p.single
    if not demo and p.edge ~= edge then
        p.edge = edge
        K.put(p.reload, p, edge, 40)
    end
    local gaps = ready and not s.demo and K.gaps(s) or nil
    p.badge:SetShown(result ~= "")
    p.flag:SetShown(gaps ~= nil)
    local tag = result ~= "" and K.paintPill(p.badge, result, tone)+6 or 0
    local mark = gaps and K.paintPill(p.flag, T("数据不全","Incomplete"), "gold")+6 or 0
    local title = F.fightName(s)
    local span = math.min(K.measure(title, 19)+4, ui.artRoom+16-nameX-10-tag-mark)
    K.put(p.name, p, nameX, 10, span, 26)
    p.name:SetText(title)
    K.put(p.badge, p, nameX+span+6, 13)
    K.put(p.flag, p, nameX+span+6+tag, 13)
    p.flag.tip = gaps
    local boss = F.bossFor(s)
    local spirits = boss and boss.encounter == 3349 and not demo
    p.spirits:SetShown(spirits and true or false)
    local room = edge-nameX-10
    if spirits then
        room = room - p.spirits:GetWidth()-14
        K.put(p.spirits, p, nameX+room+14, 36)
    end
    K.put(p.sub, p, nameX, 37, room, 18)
    p.sub:SetText(facts(s, zone))
    p.older:SetShown(paged)
    p.newer:SetShown(paged)
    p.count:SetShown(paged)
    K.can(p.older, not locked and F.index and F.index < #F.history)
    K.can(p.newer, not locked and F.index and F.index > 1)
    p.count:SetText(F.index and string.format(T("第 %d / %d 场","Fight %d / %d"), #F.history-F.index+1, #F.history) or "")
    p.all:SetShown(not demo)
    K.can(p.all, not locked)
    p.reload:SetShown(not demo)
    K.can(p.reload, not locked)
    local deaths = ready and s.stats.Deaths.total or 0
    place(p, ready, deaths > 0 and K.measure(tostring(deaths), 12)+5 or 0)
    p.tabs.Deaths.count:SetText(deaths > 0 and tostring(deaths) or "")
    local current = ui.view == "mana" and p.mana or p.tabs[ready and F.tab or "Overview"]
    for _, b in ipairs(p.row) do
        local on = b == current
        b.line:SetShown(on)
        K.ink(b.caption, on and "text" or "muted")
    end
    K.tint(p.mana.drop, current == p.mana and "power" or "faint")
    for tab, box in pairs(p.variants) do
        local on = ready and ui.view == "report" and tab == F.tab
        box:SetShown(on)
        if on then K.choose(box, ui.variant[tab] and 2 or 1) end
    end
end
