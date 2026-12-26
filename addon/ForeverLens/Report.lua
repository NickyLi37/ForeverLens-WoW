-- The report page shows one fight. Its header picks the fight and the tabs
-- pick the view. Every number is a finished post-combat snapshot.
local _, F = ...
if not F.active then return end
local T, K, ui, fmt = F.T, F.kit, F.ui, F.fmt
local page, sections = {}, {}
F.pages.report, F.sections = page, sections
local labels = {Overview = T("概览","Overview"), Actions = T("打断与驱散","Interrupts & dispels")}
local tabIndex = {}
for i, key in ipairs(F.tabs) do tabIndex[key] = i end
-- The page below the tabs. Every section draws inside this box.
local bodyTop, bodyTall = 80, 400
K.bodyTall = bodyTall
function K.tabLabel(key) return labels[key] or F.metric[key].label end
-- Won or lost. A fight without a known result says nothing.
function F.outcome(s)
    if s.result == "wipe" then return T("未击杀","Wipe"), "red" end
    if s.result == "kill" then return T("击杀","Kill"), "green" end
    return "", "muted"
end

-- A partial metric has no trustworthy team total, so it has no shares either.
function K.total(s, key)
    local data = s and s.stats and s.stats[key]
    if not data or not data.known or data.partial then return end
    return data.total
end
-- Confirmed deaths. A record that waits for confirmation is not one of them, and
-- none at all is only certain when the list is complete.
function K.fallen(data)
    return data.known and (data.total > 0 or not data.partial) and tostring(data.total) or "—"
end
function K.rate(key, data)
    if data and data.byAmount then return nil end
    return F.metric[key] and F.metric[key].rate
end
function K.value(row, rate)
    if rate then return row.rate end
    return row.amount
end
function K.rows(s, key)
    local data = s and s.stats and key and s.stats[key]
    return data and data.rows or {}
end
function K.metricKey()
    local tab = F.tab
    if tab == "Deaths" then return tab end
    return F.metric[tab] and (ui.variant[tab] or tab) or nil
end
function K.remember(row)
    ui.focus = nil
    if row and (row.person or row.rid) then ui.focus = {person=row.person, rid=row.rid, at=row.time} end
end
function K.restore(rows)
    local focus, match = ui.focus, nil
    if not focus then
        if ui.selected > #rows then F.resetPages() end
        return
    end
    for i, r in ipairs(rows) do
        if r.person == focus.person and r.rid == focus.rid and (focus.rid or r.time == focus.at) then
            if match then F.resetPages(); return end
            match = i
        end
    end
    if not match then F.resetPages(); return end
    -- A late update can move the chosen row. Keep it in view.
    if ui.selected ~= match then ui.revealing = true end
    ui.selected = match
end
-- Scroll just far enough to show a row that was chosen somewhere else.
function K.reveal(visible, total)
    if ui.revealing then
        ui.revealing = nil
        if ui.selected <= ui.offset then ui.offset = ui.selected-1
        elseif ui.selected > ui.offset+visible then ui.offset = ui.selected-visible end
    end
    ui.offset = K.clamp(ui.offset, visible, total)
end
function K.jump(tab, row, variant)
    F.closeMenu()
    F.tab = tab
    ui.variant[tab] = variant
    F.resetPages()
    K.remember(row)
    if row and not ui.focus then
        -- A member without a name can only be found by the row itself.
        for i, r in ipairs(K.rows(F.current, K.metricKey())) do
            if r == row then ui.selected = i end
        end
    end
    ui.revealing = true
    F.draw()
end
-- What this fight's numbers lack, one metric per line. Nothing when they are
-- whole. A hunter who may have feigned death is marked on the row instead.
function K.gaps(s)
    local list = {}
    for _, meta in ipairs(F.metrics) do
        local data = s.stats[meta.key]
        if not data.known then
            if not data.silent then list[#list+1] = meta.label .. "  ·  " .. T("无数据","No data") end
        elseif data.partial and (data.gap or not data.pending) then
            list[#list+1] = meta.label .. "  ·  " .. (data.reported and (fmt(data.total) .. " / " .. fmt(data.reported))
                or T("部分数据","Partial"))
        end
    end
    return #list > 0 and table.concat(list, "\n") or nil
end
-- One word for an empty list: nothing happened, or the game did not say.
-- Beside a figure the 0 has said the first already.
function K.nothing(data, counted)
    if not data.known or data.partial then return T("无数据","No data") end
    return counted and "" or T("无记录","None")
end
function K.primary(b)
    K.fill(b.bg, "accent")
    K.ink(b.caption, "onAccent")
    return b
end

-- A member row. The bar ends before the figures, so no number ever sits on
-- a colour edge. The body is quiet and the cap carries the class colour.
-- A short list gets taller rows: Fit moves every part to the new height.
local Row = {}
function Row.Fit(b, tall)
    if b.tall == tall then return end
    b.tall = tall
    local big = tall >= 30
    local size, thick = big and 24 or 16, big and 7 or 5
    local left = big and 54 or 42
    b.left, b.top, b.thick, b.size = left, (tall-thick)/2, thick, big and 13 or 12
    b:SetHeight(tall)
    b.hover:SetHeight(tall)
    b.chosen:SetHeight(tall)
    b.mark:SetHeight(tall)
    b.rank:SetHeight(tall)
    b.icon:Resize(size, big and 23 or 22, (tall-size)/2)
    b.icon:Move(big and 23 or 22, (tall-size)/2)
    -- Reserve a real name column. Compact ranks use the same thin, solid
    -- comparison bars as the desktop table instead of painting over names.
    local space = b.edge-left-8
    b.reach = math.max(16, math.min(math.floor(space*.48), space-64))
    b.start = b.edge-7-b.reach
    K.put(b.track, b, b.start, b.top, b.reach, thick)
    K.put(b.bar, b, b.start, b.top, 1, thick)
    K.font(b.name, b.size)
    for i, cell in ipairs(b.cells) do
        cell:SetHeight(tall)
        K.font(cell, b.size)
    end
end
function K.memberRow(parent, x, y, w, h, cols, action)
    local b = K.button(parent, x, y, w, h, "", action, nil, "plain")
    b.wide = w
    b.chosen = K.block(b, 0, 0, w, h, "pick")
    b.mark = K.block(b, 0, 0, 2, h, "accent", "ARTWORK")
    b.chosen:Hide()
    b.mark:Hide()
    b.track = K.block(b, 42, 2, w, h-4, "text", "BACKGROUND", .07)
    b.bar = K.block(b, 42, 2, w, h-4, nil, "BORDER")
    b.rank = K.text(b, 0, 0, 17, h, "", 12, "faint", "RIGHT")
    b.icon = K.icon(b, 22, (h-16)/2, 16)
    b.name = K.elide(K.text(b, 48, 0, 10, h, "", 12))
    b.me = K.text(b, 48, 0, 10, h, F.me, 12, "gold")
    b.meWidth = K.measure(F.me, 12)+2
    b.cells, b.edge = {}, w
    for i, c in ipairs(cols) do
        b.cells[i] = K.text(b, c[1], 0, c[2], h, "", 12, c[3] or "text", "RIGHT")
        b.edge = math.min(b.edge, c[1])
    end
    b.Fit = Row.Fit
    b:Fit(h)
    return b
end
function K.paintMember(b, s, row, rank, value, top, chosen)
    b.rank:SetText(rank and tostring(rank) or "")
    b.icon:Unit(row)
    local name = F.displayName(s, row)
    local mine = row.mine and not F.db.hideNames or false
    local at = b.left+1
    local span = math.min(K.measure(name, b.size)+2, b.start-at-4-(mine and b.meWidth+4 or 0))
    K.put(b.name, b, at, 0, span, b.tall)
    b.name:SetText(name)
    b.me:SetShown(mine)
    if mine then K.put(b.me, b, at+4+span, 0, b.meWidth, b.tall) end
    local filled = value and top and top > 0 and value > 0 or false
    b.bar:SetShown(filled)
    b.track:SetShown(filled)
    if filled then
        local r, g, bl = K.classRGB(row)
        b.bar:SetColorTexture(r, g, bl, .9)
        b.bar:SetWidth(math.max(2, b.reach*math.min(1, value/top)))
    end
    b.chosen:SetShown(chosen or false)
    b.mark:SetShown(chosen or false)
    K.ink(b.rank, chosen and "accent" or "faint")
end

local function step(delta)
    if F.locked() or F.demo or not F.index then return end
    F.closeMenu()
    F.select(F.index+delta)
end
local function reload()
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
    F.draw()
end
function page.create(stage)
    local p = K.frame("Frame", stage, 0, 0, K.width, K.stage)
    ui.report = p
    K.paintCard(p, 0, 0, K.width, 74)
    p.scene = K.scene(p, 145, 1, 672, 72, .95, true)
    p.face = K.icon(p, 12, 5, 36)
    p.name = K.elide(K.text(p, 56, 4, 200, 20, "", 17))
    p.badge = K.pill(p, 0, 6, 16)
    p.flag = K.pill(p, 0, 6, 16, true)
    p.sub = K.elide(K.text(p, 56, 25, 400, 16, "", 12, "secondary"))
    local all = T("全部场次","All fights")
    local w = K.measure(all, 12)+30
    p.all = K.button(p, K.width-12-w, 11, w, 22, all, function() F.toggleMenu("picker") end, nil, "field")
    K.put(p.all.caption, p.all, 8, 0, w-26, 22)
    p.all.caption:SetJustifyH("LEFT")
    p.all.glyph = K.glyph(p.all, "caret", w-18, 5, 12, "muted")
    local x = K.width-20-w
    local span = K.measure("30 / 30", 12)+12
    p.newer = K.iconButton(p, x-22, 11, 22, "next", function() step(-1) end, T("较新的战斗","Newer fight"))
    p.count = K.text(p, x-22-span, 11, span, 22, "", 12, "secondary", "CENTER")
    p.older = K.iconButton(p, x-44-span, 11, 22, "prev", function() step(1) end, T("较早的战斗","Older fight"))
    p.reload = K.iconButton(p, x-72-span, 11, 22, "refresh", reload, T("刷新统计","Refresh"))
    p.paged, p.single = x-72-span, x-22
    local leave = T("退出示例","Close sample")
    w = K.measure(leave, 12)+20
    p.leave = K.button(p, K.width-12-w, 11, w, 22, leave, function() F.leaveDemo() end, nil, "field")
    p.demo = K.width-12-w
    local mana = T("回蓝记录","Mana history")
    p.mana = K.button(p, 0, 11, K.measure(mana,12)+36, 22, mana, F.personalMana.openReport, nil, "control")
    p.mana.glyph = K.glyph(p.mana, "mana", 7, 4, 14, "power")
    K.put(p.mana.caption,p.mana,23,0,p.mana:GetWidth()-29,22)
    p.tabs = {}
    x = 12
    local tabsWidth = 0
    for _, key in ipairs(F.tabs) do tabsWidth = tabsWidth + K.measure(K.tabLabel(key), 12) + 22 end
    for _, key in ipairs(F.tabs) do
        local label = K.tabLabel(key)
        -- Reserve room for the variant picker and the death count in
        -- languages with long tab titles. Keep the death badge padding.
        w = K.measure(label, 12) + (tabsWidth>590 and key~="Deaths" and 12 or 20)
        local b = K.button(p, x, 49, w, 20, label, function() switch(key) end, nil, "plain")
        b.bg = K.round(b, 0, 0, w, 20, "pick")
        b.line = K.block(b, 0, 19, w, 2, "accent", "ARTWORK")
        b.base = w
        p.tabs[key] = b
        x = x+w+2
    end
    -- The death count sits beside the label, so the label keeps to its own width.
    local fallen = p.tabs.Deaths
    K.put(fallen.caption, fallen, 10, 0, fallen.base-20, 20)
    fallen.caption:SetJustifyH("LEFT")
    fallen.count = K.text(fallen, 0, 0, 30, 20, "", 12, "red")
    local function variant(tab, other)
        local box = K.segment(p, 0, 48, 22, {F.metric[tab].label, F.metric[other].label}, function(i)
            local value = i == 2 and other or nil
            if ui.variant[tab] == value then return end
            ui.variant[tab] = value
            F.resetPages()
            F.draw()
        end)
        K.put(box, p, K.width-12-box.width, 48)
        return box
    end
    p.variants = {HealingDone=variant("HealingDone", "Absorbs"), DamageTaken=variant("DamageTaken", "AvoidableDamageTaken")}
    p.rule = K.line(p, 5, 73, K.width-10, false, "line", "ARTWORK")
    p.body = K.frame("Frame", p, 12, bodyTop, 796, bodyTall)
    return p
end
function page.render(p, locked)
    local s = F.current
    if not tabIndex[F.tab] then F.tab = "Overview" end
    local key = F.tab
    local boss, zone = F.bossFor(s), F.instFor(s)
    local ready = s and s.stats and true or false
    p.face:Boss(boss, s)
    p.face:SetShown(s ~= nil)
    K.paintScene(p.scene, ready and zone)
    local demo = F.demo and true or false
    local paged = not demo and #F.history > 1
    -- The pager leaves the header when there is nothing to page through.
    local edge = demo and p.demo or (paged and p.paged or p.single)
    if not demo and p.edge ~= edge then
        p.edge = edge
        K.put(p.reload, p, edge, 11)
    end
    local linked = F.personalMana.forReport(s)
    p.mana:SetShown(s~=nil)
    local manaText = linked and T("我的回蓝","My mana") or T("回蓝记录","Mana history")
    local manaWidth = K.measure(manaText, 12)+34
    K.resize(p.mana, manaWidth, 22)
    K.put(p.mana.caption, p.mana, 23, 0, manaWidth-29, 22)
    p.mana.caption:SetText(manaText)
    K.put(p.mana,p,edge-8-manaWidth,11)
    local room = edge-72-manaWidth
    p.name:SetShown(s ~= nil)
    p.sub:SetShown(s ~= nil)
    local gaps = ready and not s.demo and K.gaps(s) or nil
    p.flag:SetShown(gaps ~= nil)
    local result, tone = "", nil
    if s then result, tone = F.outcome(s) end
    p.badge:SetShown(result ~= "")
    K.fill(p.face.edge, tone or "line")
    if s then
        local tag = result ~= "" and K.paintPill(p.badge, result, tone, true)+6 or 0
        local mark = gaps and K.paintPill(p.flag, T("数据不全","Incomplete"), "gold")+6 or 0
        local span = math.min(K.measure(s.name or F.title, 17)+4, room-tag-mark-2)
        K.put(p.name, p, 56, 4, span, 20)
        p.name:SetText(s.name or F.title)
        K.put(p.badge, p, 64+span, 6)
        K.put(p.flag, p, 64+span+tag, 6)
        p.flag.tip = gaps
        local parts = {}
        if zone then parts[1] = zone.name end
        if s.size then parts[#parts+1] = string.format(T("%d 人","%d-player"), s.size) end
        parts[#parts+1] = F.time(s.duration)
        -- When the fight was seen, as in the list. A later read does not move it.
        local clock = s.id and F.seen[s.id]
        if clock then parts[#parts+1] = clock end
        K.put(p.sub, p, 56, 25, room, 16)
        p.sub:SetText(table.concat(parts, "  ·  "))
    end
    p.older:SetShown(paged)
    p.newer:SetShown(paged)
    p.count:SetShown(paged)
    K.can(p.older, not locked and F.index and F.index < #F.history)
    K.can(p.newer, not locked and F.index and F.index > 1)
    p.count:SetText(F.index and ((#F.history-F.index+1) .. " / " .. #F.history) or "")
    p.all:SetShown(not demo and s ~= nil)
    K.can(p.all, not locked)
    K.tint(p.all.glyph, ui.menu == "picker" and "accent" or "muted")
    p.reload:SetShown(not demo and s ~= nil)
    K.can(p.reload, not locked)
    p.leave:SetShown(demo)
    for k, b in pairs(p.tabs) do
        b:SetShown(ready)
        b.bg:SetShown(k == key)
        b.line:SetWidth(b:GetWidth())
        b.line:SetShown(k == key)
        K.ink(b.caption, k == key and "text" or "muted")
    end
    p.rule:SetShown(ready)
    local fallen = ready and s.stats.Deaths.total or 0
    local deaths = p.tabs.Deaths
    local extra = fallen > 0 and K.measure(tostring(fallen), 12)+6 or 0
    if deaths.extra ~= extra then
        deaths.extra = extra
        K.resize(deaths, deaths.base+extra, 20)
        K.put(deaths.count, deaths, deaths.base-8, 0, extra+2, 20)
    end
    deaths.count:SetText(fallen > 0 and tostring(fallen) or "")
    for tab, box in pairs(p.variants) do
        local on = ready and tab == key
        box:SetShown(on)
        if on then K.choose(box, ui.variant[tab] and 2 or 1) end
    end
    local which = not ready and "Start" or (sections[key] and key or "Ranking")
    for id, section in pairs(sections) do
        if section.frame and id ~= which then section.frame:SetShown(false) end
    end
    local section = sections[which]
    -- Without tabs the first card moves up, and to the top when there is no fight at all.
    local y = ready and bodyTop or (s and 52 or 12)
    if p.bodyY ~= y then
        p.bodyY = y
        K.put(p.body, p, 12, y)
    end
    if not section.frame then section.frame = section.create(p.body) end
    section.frame:SetShown(true)
    section.render(section.frame, s, locked)
end

-- First use, an unavailable meter and an unmatched result are different
-- states. Each keeps a way to the sample, the guides and the log settings.
local start = {}
sections.Start = start
local function action(v, label, run, primary)
    local b = K.button(v, 24, 0, K.measure(label, 12)+28, 26, label, run, nil, "control")
    if primary then K.primary(b) end
    return b
end
-- What a report needs, one line each: its state and, when it is off, the
-- button that turns it on.
local function check(v, i, title, run)
    local b = K.frame("Frame", v, 24, 0, 460, 30)
    b.dot = K.block(b, 0, 12, 6, 6, "green", "ARTWORK")
    b.title = K.elide(K.text(b, 16, 0, 200, 30, title, 13))
    b.value = K.elide(K.text(b, 220, 0, 110, 30, "", 12, "muted"))
    if i < 3 then K.line(b, 0, 29, 460) end
    if run then
        local label = T("开启","Turn on")
        local w = math.max(K.measure(label, 12), i==2 and K.measure(T("设置","Settings"),12) or 0)+24
        if i==2 then b.value:SetWidth(460-w-220-8) end
        b.fix = K.primary(K.button(b, 460-w, 4, w, 22, label, run))
    end
    return b
end
local function paintCheck(b, good, value)
    local tone = good and "green" or (good == nil and "faint" or "gold")
    K.fill(b.dot, tone)
    K.say(b.value, value, good and "muted" or tone)
    if b.fix then b.fix:SetShown(good == false) end
end
function start.create(parent)
    local v = K.panel(parent, 0, 0, 796, 425, "panel", "line")
    v.scene = K.scene(v, 1, 1, 794, 230, .9)
    v.shade = K.block(v, 1, 1, 520, 230, nil, "ARTWORK")
    v.caption = K.text(v, 24, 60, 700, 32, "", 24)
    v.note = K.text(v, 24, 100, 520, 52, "", 13, "secondary", "LEFT", true)
    v.segment = action(v, T("查看分段","View segment"), F.openSegment, true)
    v.browse = action(v, T("全部场次","All fights"), F.findSegments, true)
    v.reload = action(v, T("刷新统计","Refresh"), reload)
    v.try = action(v, T("看示例战报","See a sample report"), F.showDemo, true)
    v.mana = action(v, T("回蓝记录","Mana history"), F.personalMana.openReport)
    v.guide = action(v, T("首领攻略","Boss guides"), function() F.openGuide("", true) end)
    v.lead = K.text(v, 24, 256, 460, 20, T("状态","Status"), 13, "secondary")
    v.checks = {
        check(v, 1, F.text(_G.DAMAGE_METER_LABEL) or T("伤害统计","Damage meter")),
        check(v, 2, T("副本自动记录","Auto logging"), function()
            local inside, kind = F.zone()
            if inside and not F.autoFor(kind) and F.db.auto then F.open("settings"); return end
            if not F.db.autoParty and not F.db.autoRaid then F.open("settings"); return end
            if not F.db.auto then F.db.auto = true end
            F.syncLog(true)
            F.checkInstance()
            F.draw()
        end),
        check(v, 3, T("高级战斗日志","Advanced combat logging"), function() F.setAdvanced(true) end),
    }
    for i, b in ipairs(v.checks) do K.put(b, v, 24, 280+(i-1)*30) end
    return v
end
function start.render(v, s, locked)
    local caption, note
    local unavailable = F.hint and not locked and F.hint or nil
    local candidate = s and s==F.unlinked and not unavailable and (s.preview or s.candidate)
    if unavailable then
        caption = T("读不到伤害统计","Damage meter unavailable")
        note = unavailable ~= caption and unavailable or nil
    elseif s then
        -- The header names the pull and its result. This says why there are no numbers.
        caption = s.dirty and T("脱战后更新","Updates after combat")
            or candidate and F.previewNote(candidate)
            or F.pending and T("正在读取统计…","Reading the meter…")
            or T("没有匹配到这一场的统计。","No meter segment matches this fight.")
    elseif locked then
        caption, note = T("战斗中","In combat"), T("脱战后更新","Updates after combat")
    else
        caption = T("还没有战斗记录","No fights yet")
    end
    v.caption:SetText(caption)
    v.note:SetText(note or "")
    local browse = s and s==F.unlinked and not unavailable and not candidate and #F.history>1
    v.browse:SetShown(browse and true or false)
    v.segment:SetShown(candidate and true or false)
    v.reload:SetShown((unavailable or s) and not locked and true or false)
    v.try:SetShown(not F.demo and not s and not locked)
    v.mana:SetShown(not s)
    v.guide:SetShown(F.moduleEnabled("guide") and (not s or locked))
    for _, b in ipairs({v.browse, v.segment}) do K.can(b, not locked) end
    local x = 24
    for _, b in ipairs({v.segment, v.browse, v.reload, v.try, v.mana, v.guide}) do
        if b:IsShown() then
            K.put(b, v, x, 166)
            x = x+b:GetWidth()+8
        end
    end
    local zone = F.instFor(s) or F.instFor({encounter=3341})
    K.paintScene(v.scene, zone)
    K.fade(v.scene.veil, "panel", 1, 0, true)
    K.fade(v.shade, "panel", 1, 0)
    local logging = F.logging()
    paintCheck(v.checks[1], not unavailable, unavailable and T("不可用","Unavailable") or T("已开启","On"))
    local inside, kind = F.zone()
    local enabled = F.hasAuto() and (not inside or F.autoFor(kind))
    local auto = v.checks[2]
    auto.title:SetText(F.db.auto and F.db.autoParty and F.db.autoRaid and T("副本自动记录","Auto logging") or F.logScope())
    local value = logging and T("记录中","Recording") or F.logLabel()
    local needsAction = not enabled or K.resumable()
    local good
    if logging then good=true elseif needsAction then good=false end
    paintCheck(auto, good, value)
    auto.fix:SetShown(needsAction and true or false)
    auto.fix.caption:SetText(F.db.auto and not enabled and T("设置","Settings") or T("开启","Turn on"))
    -- The client's setting, and whether our own running log has it too. The button
    -- cannot change a log the player started, so that one does not count.
    local advanced = F.advancedOn() and (F.advanced() or not F.ownLog)
    paintCheck(v.checks[3], advanced, advanced and T("已开启","On") or T("未开启","Off"))
    for _, b in ipairs(v.checks) do if b.fix then K.can(b.fix, not locked) end end
end

-- The overview answers the first questions after a pull on one screen:
-- what happened, the five team figures, who did what, and who fell.
local overview, listTop = {}, 56
sections.Overview = overview
local function heading(v, x, y, w, run, metric)
    local h = K.button(v, x, y, w, 20, "", run, nil, "plain")
    h.wide, h.x = w, x
    if K.metricGlyph[metric] then h.glyph = K.glyph(h, K.metricGlyph[metric], 0, 3, 13, K.metricTone[metric]) end
    K.put(h.caption, h, 0, 0, w-120, 18)
    h.caption:SetJustifyH("LEFT")
    K.font(h.caption, 13)
    K.ink(h.caption, "text")
    h.figure = K.text(h, w-134, 0, 120, 18, "", 12, "muted", "RIGHT")
    K.glyph(h, "next", w-10, 4, 10, "faint")
    h.rule = K.line(v, x, y+19, w)
    h.note = K.text(v, x, y+24, w, 17, "", 12, "faint", "LEFT")
    return h
end
local function move(v, h, y)
    K.put(h, v, h.x, y)
    K.put(h.rule, v, h.x, y+19)
    K.put(h.note, v, h.x, y+24)
end
-- A long figure falls back to its short form before the title is cut.
local function caption(h, label, figure, key, short)
    if short and K.measure(label, 13)+K.measure(figure, 12)+26 > h.wide then figure = short end
    local span = math.min(K.measure(figure, 12)+2, h.wide-60)
    K.put(h.figure, h, h.wide-14-span, 0, span, 18)
    K.say(h.figure, figure, key or "muted")
    -- The symbol gives way before the title is cut.
    local left = h.glyph and K.measure(label, 13)+span+42 <= h.wide and 18 or 0
    if h.glyph then h.glyph:SetShown(left > 0) end
    K.put(h.caption, h, left, 0, h.wide-22-left-span, 18)
    h.caption:SetText(label)
end
local function members(v, x, w, count, cols, tab, variant, metric)
    local c = {rows={}, x=x, head=heading(v, x, listTop, w, function() K.jump(tab, nil, variant) end, metric or variant or tab)}
    for i = 1, count do
        c.rows[i] = K.memberRow(v, x, 0, w, 20, cols, function(b)
            if b.row then K.jump(tab, b.row, variant) end
        end)
    end
    return c
end
-- A party of up to six gets one table with every metric. Six lists of one to
-- five rows leave most of the page empty and scatter one person over it.
local party = {
    {"DamageDone", 86}, {"HealingDone", 86}, {"DamageTaken", 86}, {"AvoidableDamageTaken", 86},
    {"Interrupts", 84}, {"Dispels", 82}, {"Deaths", 82},
}
local function partyTable(v)
    local t = K.frame("Frame", v, 0, listTop, 796, bodyTall-listTop)
    K.text(t, 52, 0, 140, 18, T("成员","Member"), 12, "faint")
    K.line(t, 0, 19, 796)
    t.heads, t.rows = {}, {}
    local x = 204
    for i, c in ipairs(party) do
        local key, w = c[1], c[2]
        local b = K.button(t, x, 0, w, 20, "", function()
            local avoid = key == "AvoidableDamageTaken"
            K.jump((key == "Interrupts" or key == "Dispels") and "Actions" or avoid and "DamageTaken" or key, nil, avoid and key or nil)
        end, nil, "plain")
        b.key, b.x0, b.wide = key, x, w
        b.glyph = K.glyph(b, K.metricGlyph[key], 0, 3, 13, K.metricTone[key])
        t.heads[i] = b
        x = x+w
    end
    for i = 1, 6 do
        local b = K.button(t, 0, 21+(i-1)*52, 796, 52, "", function(self)
            if self.row then K.jump(self.metric, self.row, self.variant) end
        end, nil, "plain")
        -- Rows grow with the space a small party leaves. Their content stays in the middle.
        b.pad = K.frame("Frame", b, 0, 0, 796, 52)
        b.icon = K.icon(b.pad, 8, 9, 34)
        b.name = K.elide(K.text(b.pad, 52, 7, 150, 20, "", 15))
        b.me = K.text(b.pad, 52, 7, 10, 20, F.me, 12, "gold")
        b.main, b.cells = {}, {}
        for n = 1, 3 do
            b.main[n] = {icon=K.icon(b.pad, 52+(n-1)*50, 29, 15), share=K.text(b.pad, 70+(n-1)*50, 28, 40, 17, "", 12, "muted")}
        end
        for n, head in ipairs(t.heads) do
            local right = head.x0+head.wide-6
            local cell = {text=K.text(b.pad, head.x0, 8, head.wide-6, 20, "", 15, "text", "RIGHT")}
            if n <= 4 then
                cell.track = K.block(b.pad, right-72, 35, 72, 4, "hair", "BORDER")
                cell.bar = K.block(b.pad, right-72, 35, 72, 4, nil, "ARTWORK")
            elseif head.key == "Deaths" then cell.note = K.elide(K.text(b.pad, head.x0-60, 28, head.wide+54, 17, "", 12, "red", "RIGHT")) end
            b.cells[n] = cell
        end
        b.rule = K.line(b, 0, 51, 796)
        t.rows[i] = b
    end
    return t
end
-- The person's row, and how many there are. With an incomplete list a missing
-- name means unknown, not zero, and so does a death that is not confirmed.
function K.own(data, person)
    if not data.known or not person then return end
    local found, open, n = nil, nil, 0
    for _, row in ipairs(data.rows) do
        if row.person == person then
            if row.unconfirmed then open = open or row else found, n = found or row, n+1 end
        end
    end
    if not found and (open or data.partial and (data.gap or not data.pending)) then return open end
    return found, n
end
-- Everyone in any of the tables, damage dealers first: a healer who dealt no
-- damage still gets a row. The game stops naming members who left. Such a row
-- cannot be matched across tables and keeps only the figure it came with.
local function roster(s)
    local list, seen = {}, {}
    for n, c in ipairs(party) do
        local data = s.stats[c[1]]
        for _, row in ipairs(data.known and data.rows or {}) do
            local new = n == 1 and not row.person or row.person and not seen[row.person]
            if new and #list < 6 then
                if row.person then seen[row.person] = true end
                list[#list+1] = {row=row, key=c[1]}
            end
        end
    end
    return list
end
local function drawParty(t, s, spare)
    local list, tops = roster(s), {}
    local tall = math.min(64, math.floor((bodyTall-listTop-21-spare)/math.max(1, #list)))
    -- Symbols stand beside every column name or beside none.
    local symbol = true
    for _, head in ipairs(t.heads) do
        head.label = K.rate(head.key, s.stats[head.key]) or F.metric[head.key].label
        head.full = K.measure(head.label, 12)+2
        if head.full+17 > head.wide-4 then symbol = false end
    end
    for n, head in ipairs(t.heads) do
        local data = s.stats[head.key]
        local rate = K.rate(head.key, data)
        local span = math.min(head.full, head.wide-4)
        head.glyph:SetShown(symbol)
        K.put(head.glyph, head, head.wide-6-span-17, 3, 13, 13)
        K.put(head.caption, head, head.wide-6-span, 0, span, 18)
        head.caption:SetJustifyH("RIGHT")
        K.ink(head.caption, data.known and data.partial and (data.gap or not data.pending) and "gold" or "muted")
        head.caption:SetText(head.label)
        tops[n] = 0
        if head.key ~= "Deaths" then
            for _, row in ipairs(data.rows) do tops[n] = math.max(tops[n], K.value(row, rate) or 0) end
        end
    end
    for i, b in ipairs(t.rows) do
        local item = list[i]
        local row = item and item.row
        b:SetShown(row ~= nil)
        if row then
            -- The spells below the name and the click follow what this person mostly did.
            local hits, heals = K.own(s.stats.DamageDone, row.person), K.own(s.stats.HealingDone, row.person)
            local key, base = item.key, row
            if heals and (not hits or heals.amount > hits.amount) then key, base = "HealingDone", heals
            elseif hits then key, base = "DamageDone", hits end
            K.put(b, t, 0, 21+(i-1)*tall)
            K.resize(b, 796, tall)
            K.put(b.pad, b, 0, math.floor((tall-52)/2))
            K.put(b.rule, b, 0, tall-1)
            b.row, b.variant = base, key == "AvoidableDamageTaken" and key or nil
            b.metric = b.variant and "DamageTaken" or (key == "Interrupts" or key == "Dispels") and "Actions" or key
            b.icon:Unit(row)
            local name = F.displayName(s, row)
            local mine = row.mine and not F.db.hideNames or false
            local tag = K.measure(F.me, 12)+2
            local span = math.min(K.measure(name, 15)+2, 148-(mine and tag+6 or 0))
            K.put(b.name, b.pad, 52, 7, span, 20)
            b.name:SetText(name)
            b.me:SetShown(mine)
            if mine then K.put(b.me, b.pad, 56+span, 7, tag, 20) end
            local spells = F.metric[key].rate and F.details(s, key, base) or {}
            for n, m in ipairs(b.main) do
                local e = spells[n]
                local known = e and e.amount and base.amount > 0 and not base.conflictingSpells or false
                m.icon:SetShown(known)
                m.share:SetShown(known)
                if known then m.icon:File(e.icon); m.share:SetText(string.format("%.0f%%", 100*e.amount/base.amount)) end
            end
            for n, head in ipairs(t.heads) do
                local cell, data = b.cells[n], s.stats[head.key]
                local found, count = K.own(data, row.person)
                if not row.person and head.key == item.key then found = row end
                local value
                -- Two sources with one identity are never summed, and neither is taken for the person.
                if head.key == "Deaths" then value = count
                -- Two sources with one identity: neither is this member's figure for certain.
                elseif found and (count or 1) == 1 then value = K.value(found, K.rate(head.key, data))
                elseif count == 0 then value = 0 end
                K.say(cell.text, value and (n > 4 and F.whole(value) or fmt(value)) or "—",
                    (value or 0) == 0 and "faint" or (head.key == "Deaths" and "red" or "text"))
                if cell.bar then
                    local filled = (value or 0) > 0 and tops[n] > 0
                    cell.track:SetShown(value ~= nil)
                    cell.bar:SetShown(filled)
                    if filled then
                        local r, g, c = K.classRGB(row)
                        cell.bar:SetColorTexture(r, g, c, 1)
                        cell.bar:SetWidth(math.max(2, 72*math.min(1, value/tops[n])))
                    end
                end
                if cell.note then
                    local open = found and found.unconfirmed
                    K.say(cell.note, open and T("待核实","Unconfirmed") or found and found.time and F.time(found.time) or "", open and "gold" or "red")
                end
            end
        end
    end
    return listTop+21+tall*#list
end
local tiles = {
    {"DamageDone", "DamageDone"}, {"HealingDone", "HealingDone"}, {"Interrupts", "Actions"},
    {"Dispels", "Actions"}, {"Deaths", "Deaths"},
}
local damageRows = math.floor((bodyTall-listTop-20)/20)
function overview.create(parent)
    local v = K.frame("Frame", parent, 0, 0, 796, bodyTall)
    K.paintCard(v, -12, listTop-4, K.width, bodyTall-listTop+12)
    v.dividers = {
        K.line(v, 300, listTop+3, bodyTall-listTop-6, true, "line", "ARTWORK"),
        K.line(v, 560, listTop+3, bodyTall-listTop-6, true, "line", "ARTWORK"),
    }
    v.tiles = {}
    local step = 70
    for i, item in ipairs(tiles) do
        local tile = K.tile(v, 796-(#tiles-i+1)*step+4, 0, step-4, 48, "", function() K.jump(item[2]) end)
        v.tiles[i] = tile
        K.put(tile.value, tile, 4, 4, step-12, 22)
        tile.tone = K.metricTone[item[1]]
        tile.wash = K.block(tile, 2, 2, step-8, 43, nil, "BORDER")
        tile.rule = K.round(tile, 8, 46, step-20, 2, tile.tone, "ARTWORK", .74)
    end
    local wide = 796-#tiles*step-4
    v.strip = K.card(v, 0, 0, wide, 48, "panel", "hair")
    v.tone = K.block(v.strip, 3, 6, 3, 36, "accent", "ARTWORK")
    v.wash = K.block(v.strip, 5, 1, 174, 46, nil, "ARTWORK")
    v.headline = K.elide(K.text(v.strip, 14, 5, wide-24, 20, "", 15))
    v.wide = wide
    v.more = K.link(v.strip, 0, 25, 18, T("看阵亡经过","See deaths"), function() K.jump("Deaths") end)
    v.more.x0 = wide-8-v.more:GetWidth()
    K.put(v.more, v.strip, v.more.x0, 25)
    v.cause = K.elide(K.text(v.strip, 14, 25, wide-32-v.more:GetWidth(), 18, "", 12, "secondary"))
    v.damage = members(v, 0, 292, damageRows, {{200, 44, "muted"}, {248, 42}}, "DamageDone")
    v.thumb = K.thumb(v, 294, listTop+20, damageRows*20)
    K.wheel(v, function(delta)
        local total = #K.rows(F.current, "DamageDone")
        local target = K.clamp((ui.overviewOffset or 0)+delta*3, damageRows, total)
        if target == ui.overviewOffset then return end
        ui.overviewOffset = target
        F.draw()
    end)
    v.healing = members(v, 308, 246, 7, {{154, 44, "muted"}, {202, 42}}, "HealingDone")
    v.avoid = members(v, 308, 246, 10, {{192, 52}}, "DamageTaken", "AvoidableDamageTaken")
    v.deaths = {rows={}, head=heading(v, 566, listTop, 230, function() K.jump("Deaths") end, "Deaths")}
    v.lane = K.block(v, 566, 0, 230, 12, "surface", "ARTWORK")
    v.ticks = {}
    for i = 1, 40 do v.ticks[i] = K.block(v, 566, 0, 2, 12, "red", "OVERLAY") end
    for i = 1, 8 do
        local b = K.button(v, 566, 0, 230, 20, "", function(self)
            if self.row then K.jump("Deaths", self.row) end
        end, nil, "plain")
        b.time = K.text(b, 0, 0, 38, 20, "", 12, "red")
        b.icon = K.icon(b, 42, 2, 16)
        b.name = K.elide(K.text(b, 64, 0, 76, 20, "", 12))
        b.cause = K.elide(K.text(b, 142, 0, 86, 20, "", 12, "muted", "RIGHT"))
        b.tipSide = "ANCHOR_LEFT"
        v.deaths.rows[i] = b
    end
    v.interrupts = members(v, 566, 230, 3, {{176, 52}}, "Actions", nil, "Interrupts")
    v.dispels = members(v, 566, 230, 3, {{176, 52}}, "Actions", nil, "Dispels")
    -- A key cast that got through, or a debuff nobody removed. Shown only when the numbers prove it.
    v.alarms = {}
    for i = 1, 2 do
        local b = K.button(v, 566, 0, 230, 26, "", function() K.jump("Actions") end, nil, "plain")
        b.back = K.block(b, 0, 0, 230, 24, "gold", "BACKGROUND", .1)
        b.side = K.block(b, 0, 0, 2, 24, "gold", "ARTWORK")
        b.icon = K.icon(b, 8, 4, 16)
        b.name = K.elide(K.text(b, 30, 0, 110, 24, "", 12, "gold"))
        b.note = K.elide(K.text(b, 142, 0, 82, 24, "", 12, "secondary", "RIGHT"))
        b.tipSide = "ANCHOR_LEFT"
        v.alarms[i] = b
    end
    v.party = partyTable(v)
    v.party:Hide()
    return v
end
-- Deaths are listed with what is known about them, never more.
local function fallen(v, s, y, room)
    local deaths, used, x = s.stats.Deaths, 0, 566
    move(v, v.deaths.head, y)
    local figure = K.fallen(deaths)
    if deaths.pending then figure = figure .. "  ·  " .. deaths.pending .. T(" 待核实"," unconfirmed") end
    caption(v.deaths.head, F.metric.Deaths.label, figure, deaths.total > 0 and "red" or deaths.pending and "gold" or "muted",
        K.fallen(deaths))
    v.deaths.head.note:SetText(#deaths.rows > 0 and "" or K.nothing(deaths, true))
    local d = s.duration and s.duration > 0 and s.duration
    local lane = #deaths.rows > 0 and d and true or false
    v.lane:SetShown(lane)
    K.put(v.lane, v, x, y+24, 230, 12)
    for i, tick in ipairs(v.ticks) do
        local row = lane and deaths.rows[i]
        tick:SetShown(row and row.time and true or false)
        if row and row.time then
            K.put(tick, v, x+math.min(228, 228*row.time/d), y+24, 2, 12)
            K.fill(tick, row.unconfirmed and "gold" or "red")
        end
    end
    y = y+(lane and 40 or 22)
    room = room(y)
    for i, b in ipairs(v.deaths.rows) do
        local row = i <= room and deaths.rows[i] or nil
        b.row = row
        b:SetShown(row ~= nil)
        if row then
            used = used+1
            K.put(b, v, x, y+(i-1)*20)
            K.say(b.time, F.time(row.time), row.unconfirmed and "gold" or "red")
            b.icon:Unit(row)
            b.name:SetText(F.displayName(s, row))
            b.cause:SetText(row.unconfirmed and T("待核实","Unconfirmed") or (row.lastHit and row.lastHit.name or ""))
            b.tip = F.displayName(s, row) .. "\n" .. F.time(row.time) .. (row.lastHit and ("  ·  " .. row.lastHit.name) or "")
        end
    end
    return y+math.max(1, used)*20+10
end
local function hide(v)
    for _, c in ipairs({v.damage, v.healing, v.avoid, v.interrupts, v.dispels, v.deaths}) do
        c.head:SetShown(false)
        c.head.rule:SetShown(false)
        c.head.note:SetText("")
        for _, b in ipairs(c.rows) do b:SetShown(false) end
    end
    v.lane:SetShown(false)
    for _, tick in ipairs(v.ticks) do tick:SetShown(false) end
    K.slide(v.thumb, 0, 1, 1)
end
local function fill(v, c, s, key, y, limit, offset, exact)
    local data = s.stats[key]
    local rows, rate = data.rows, K.rate(key, data)
    local top, used = 0, 0
    for _, row in ipairs(rows) do top = math.max(top, K.value(row, rate) or 0) end
    move(v, c.head, y)
    for i, b in ipairs(c.rows) do
        local n = offset+i
        local row = i <= limit and rows[n] or nil
        b.row = row
        b:SetShown(row ~= nil)
        if row then
            used = used+1
            K.put(b, v, c.x, y+20+(i-1)*20)
            K.paintMember(b, s, row, n, K.value(row, rate), top)
            b.cells[1]:SetText(exact and F.whole(row.amount) or fmt(row.amount))
            if b.cells[2] then b.cells[2]:SetText(rate and fmt(row.rate) or "") end
            b.tip = F.displayName(s, row) .. "\n" .. F.metric[key].label .. "  " .. row.amount
        end
    end
    c.head.note:SetText(#rows > 0 and "" or K.nothing(data, true))
    local figure, total = "—", K.total(s, key)
    if total then figure = exact and F.whole(total) or fmt(total) end
    caption(c.head, F.metric[key].label, figure)
    return y+20+math.max(20, used*20)+10
end
function overview.render(v, s, locked)
    local tone = F.tone(s)
    K.fill(v.tone, tone)
    K.fade(v.wash, tone, .16, 0)
    local text = F.headline(s)
    local first, second = text:match("^(.-)\n(.*)$")
    v.headline:SetText(first or text)
    K.put(v.headline, v.strip, 14, second and 5 or 14)
    v.cause:SetText(second or "")
    K.put(v.more, v.strip, v.more.x0, second and 25 or 15)
    v.more:SetShown(#s.stats.Deaths.rows > 0)
    -- On one line the link sits beside the headline.
    v.headline:SetWidth(second and v.wide-24 or v.wide-32-v.more:GetWidth())
    local d = s.duration and s.duration > 0 and s.duration
    for i, item in ipairs(tiles) do
        local b, key = v.tiles[i], item[1]
        local meta, total = F.metric[key], K.total(s, key)
        -- Without a length there is no team rate. The total then goes by its own name.
        local rate = d and meta.rate or nil
        local value = total and (rate and fmt(total/d) or meta.rate and fmt(total) or F.whole(total)) or "—"
        if key == "Deaths" then value = K.fallen(s.stats.Deaths) end
        local active = (total or 0) > 0
        K.fade(b.wash, b.tone, active and .07 or 0, 0, true)
        b.rule:SetShown(active)
        K.font(b.value, K.measure(value, 17) <= 56 and 17 or 15)
        K.say(b.value, value, active and b.tone or "text")
        local label = rate and (T("团队","Team ") .. rate) or meta.label
        -- "Gruppe DPS" and "Gruppe HPS" would both be cut to "Gruppe …".
        if rate and K.measure(label, 12) > 62 then label = rate end
        b.label:SetText(label)
    end
    local damage = s.stats.DamageDone.rows
    local alarms = F.alarms(s)
    local small = (s.people or 0) > 0 and s.people <= 6 and #damage > 0 and #damage <= 6
    v.party:SetShown(small)
    for _, line in ipairs(v.dividers) do line:SetShown(not small) end
    local last, x = nil, 566
    if small then
        hide(v)
        last, x = drawParty(v.party, s, #alarms > 0 and 34 or 0)+10, 0
    else
        for _, c in ipairs({v.damage, v.healing, v.avoid, v.interrupts, v.dispels, v.deaths}) do
            c.head:SetShown(true)
            c.head.rule:SetShown(true)
        end
        ui.overviewOffset = K.clamp(ui.overviewOffset, damageRows, #damage)
        fill(v, v.damage, s, "DamageDone", listTop, damageRows, ui.overviewOffset)
        K.slide(v.thumb, ui.overviewOffset, damageRows, #damage)
        local y = fill(v, v.healing, s, "HealingDone", listTop, 6, 0)
        fill(v, v.avoid, s, "AvoidableDamageTaken", y, math.floor((bodyTall-y-20)/20), 0)
        -- Right column: who fell and when, then the counted actions. Three members
        -- each when the column has room for them, two when an alarm needs it.
        local function need(cap)
            return 2*30+20*(math.min(cap, math.max(1, #s.stats.Interrupts.rows))+math.min(cap, math.max(1, #s.stats.Dispels.rows)))
                +#alarms*28
        end
        local cap
        y = fallen(v, s, listTop, function(at)
            cap = bodyTall-at-10-need(3) >= 40 and 3 or 2
            return math.max(2, math.floor((bodyTall-at-10-need(cap))/20))
        end)
        y = fill(v, v.interrupts, s, "Interrupts", y, cap, 0, true)
        last = fill(v, v.dispels, s, "Dispels", y, cap, 0, true)
    end
    -- One below the other in the column, side by side under the table of a party.
    for i, b in ipairs(v.alarms) do
        local y = last+(small and 0 or (i-1)*28)
        local alarm = y+28 <= bodyTall+6 and alarms[i] or nil
        b:SetShown(alarm ~= nil)
        if alarm then
            K.put(b, v, x+(small and (i-1)*246 or 0), y)
            b.icon:File(alarm.icon)
            -- The note takes what it needs, the rest is for the name.
            local span = math.min(110, K.measure(alarm.note, 12)+4)
            K.put(b.name, b, 30, 0, 186-span, 24)
            K.put(b.note, b, 224-span, 0, span, 24)
            b.name:SetText(alarm.name)
            b.note:SetText(alarm.note)
            b.tip = alarm.name .. "  ·  " .. alarm.note .. "\n" .. alarm.advice
        end
    end
end
