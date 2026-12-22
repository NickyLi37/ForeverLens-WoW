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
function K.tabLabel(key) return labels[key] or F.metric[key].label end
function F.outcome(s)
    if s.result == "wipe" then return T("未击杀","Wipe"), "red" end
    if s.result == "kill" then return T("击杀","Kill"), "green" end
    return T("分段","Segment"), "muted"
end

-- A partial metric has no trustworthy team total, so it has no shares either.
function K.total(s, key)
    local data = s and s.stats and s.stats[key]
    if not data or not data.known or data.partial then return end
    return data.total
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
-- One row per person, or none: two sources with one identity are never summed.
function K.personRow(s, key, person)
    local data, found = s.stats[key], nil
    if not person or not data or not data.known or data.partial then return end
    for i, row in ipairs(data.rows) do
        if row.person == person then
            if found then return end
            found = row
        end
    end
    return found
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
    ui.revealing = true
    F.draw()
end
function K.source(s, locked)
    if locked then
        return T("战斗期间暂停刷新，仅展示上一场结果，脱战后自动更新。","Paused during combat—showing the previous result until combat ends.")
    end
    local text = s.demo and T("演示数据","Demo data") or T("客户端战后统计","Post-combat stats from the game")
    if s.at then text = text .. "  ·  " .. s.at .. T(" 更新"," updated") end
    local whole = true
    for _, meta in ipairs(F.metrics) do
        local data = s.stats[meta.key]
        if not data.known or data.partial then whole = false end
    end
    if not whole then return text .. "  ·  " .. T("部分统计不完整","Some stats are incomplete") end
    if s.people > 0 then text = text .. "  ·  " .. string.format(T("%d 人数据完整","Roster of %d, complete"), s.people) end
    return text
end
function K.primary(b)
    K.fill(b.bg, "accent")
    K.ink(b.caption, "onAccent")
    return b
end

-- A member row: class-coloured bar behind, then rank, icon, name and figures.
function K.memberRow(parent, x, y, w, h, cols, action)
    local b = K.button(parent, x, y, w, h, "", action, nil, "plain")
    b.wide, b.tall = w, h
    b.chosen = K.block(b, 0, 0, w, h, "surface")
    b.chosen:Hide()
    b.bar = K.block(b, 0, 2, w, h-4, nil, "BORDER")
    b.rank = K.text(b, 0, 0, 16, h, "", 12, "secondary", "RIGHT")
    b.icon = K.icon(b, 22, (h-16)/2, 16)
    b.name = K.elide(K.text(b, 44, 0, 10, h, "", 12))
    b.me = K.text(b, 44, 0, 10, h, F.me, 12, "gold")
    b.meWidth = K.measure(F.me, 12)+2
    b.cells, b.room = {}, w
    for i, c in ipairs(cols) do
        b.cells[i] = K.text(b, c[1], 0, c[2], h, "", 12, c[3] or "text", "RIGHT")
        b.room = math.min(b.room, c[1])
    end
    b.reach = b.room-6
    b.room = b.room-50
    return b
end
function K.paintMember(b, s, row, rank, value, top, chosen)
    b.rank:SetText(rank and tostring(rank) or "")
    b.icon:Unit(row)
    local name = F.displayName(s, row)
    local mine = row.mine and not F.db.hideNames or false
    local span = math.min(K.measure(name, 12)+2, b.room-(mine and b.meWidth+6 or 0))
    K.put(b.name, b, 44, 0, span, b.tall)
    b.name:SetText(name)
    b.me:SetShown(mine)
    if mine then K.put(b.me, b, 48+span, 0, b.meWidth, b.tall) end
    local filled = value and top and top > 0 and value > 0 or false
    b.bar:SetShown(filled)
    if filled then
        K.classFill(b.bar, row, .30)
        b.bar:SetWidth(math.max(1, b.reach*math.min(1, value/top)))
    end
    b.chosen:SetShown(chosen or false)
    K.ink(b.rank, chosen and "text" or "secondary")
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
    p.face = K.icon(p, 12, 6, 32)
    p.name = K.elide(K.text(p, 52, 5, 200, 18, "", 15))
    p.badge = K.panel(p, 0, 6, 40, 16, nil, "line")
    p.badge.caption = K.text(p.badge, 0, 0, 40, 16, "", 12, "muted", "CENTER")
    p.sub = K.elide(K.text(p, 52, 24, 400, 15, "", 12, "muted"))
    local all = T("全部场次","All fights")
    local w = K.measure(all, 12)+30
    p.all = K.button(p, K.width-12-w, 11, w, 22, all, function() F.toggleMenu("picker") end, nil, "control")
    K.put(p.all.caption, p.all, 8, 0, w-26, 22)
    p.all.caption:SetJustifyH("LEFT")
    p.all.glyph = K.glyph(p.all, "caret", w-18, 5, 12, "muted")
    local x = K.width-20-w
    local span = K.measure(T("场次 ","Fight ") .. "30 / 30", 12)+8
    p.newer = K.iconButton(p, x-22, 11, 22, "next", function() step(-1) end, T("较新的战斗","Newer fight"))
    p.count = K.text(p, x-22-span, 11, span, 22, "", 12, "muted", "CENTER")
    p.older = K.iconButton(p, x-44-span, 11, 22, "prev", function() step(1) end, T("较早的战斗","Older fight"))
    p.reload = K.iconButton(p, x-72-span, 11, 22, "refresh", reload, T("刷新统计","Refresh"))
    p.paged, p.single = x-72-span, x-22
    local leave = T("退出演示","End demo")
    w = K.measure(leave, 12)+20
    p.leave = K.button(p, K.width-12-w, 11, w, 22, leave, function() F.leaveDemo() end, nil, "control")
    p.demo = K.width-12-w
    K.line(p, 0, 44, K.width)
    p.tabs = {}
    x = 12
    for _, key in ipairs(F.tabs) do
        local label = K.tabLabel(key)
        w = K.measure(label, 12)+20
        local b = K.button(p, x, 49, w, 20, label, function() switch(key) end, nil, "plain")
        b.bg = K.block(b, 0, 0, w, 20, "surface")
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
    p.rule = K.line(p, 0, 73, K.width)
    p.body = K.frame("Frame", p, 12, 84, 796, 373)
    return p
end
function page.render(p, locked)
    local s = F.current
    if not tabIndex[F.tab] then F.tab = "Overview" end
    local key = F.tab
    local boss, zone = F.bossFor(s), F.instFor(s)
    p.face:Boss(boss)
    local name = s and s.name or T("等待战斗","Waiting for combat")
    local result, tone = "", "muted"
    if s then result, tone = F.outcome(s) end
    local demo = F.demo and true or false
    local paged = not demo and #F.history > 1
    -- The pager leaves the header when there is nothing to page through.
    local edge = demo and p.demo or (paged and p.paged or p.single)
    if p.edge ~= edge then
        p.edge = edge
        if not demo then K.put(p.reload, p, edge, 11) end
    end
    local room = edge-60
    local tag = s and K.measure(result, 12)+12 or 0
    local span = math.min(K.measure(name, 15)+4, room-tag-8)
    K.put(p.name, p, 52, 5, span, 18)
    p.name:SetText(name)
    p.badge:SetShown(s ~= nil)
    if s then
        K.put(p.badge, p, 60+span, 6)
        K.resize(p.badge, tag, 16)
        K.put(p.badge.caption, p.badge, 0, 0, tag, 16)
        K.say(p.badge.caption, result, tone)
        K.edgeInk(p.badge, tone == "muted" and "line" or tone)
    end
    local parts = {zone and zone.name or F.title}
    if s and s.size then parts[#parts+1] = string.format(T("%d 人","%d-player"), s.size) end
    if s then parts[#parts+1] = F.time(s.duration) end
    if not s then parts = {T("进入五人本或团本，脱战后查看统计","Enter a dungeon or raid, then review after combat")} end
    K.put(p.sub, p, 52, 24, room, 15)
    p.sub:SetText(table.concat(parts, "  ·  "))
    p.older:SetShown(paged)
    p.newer:SetShown(paged)
    p.count:SetShown(paged)
    K.can(p.older, not locked and F.index and F.index < #F.history)
    K.can(p.newer, not locked and F.index and F.index > 1)
    p.count:SetText(F.index and (T("场次 ","Fight ") .. (#F.history-F.index+1) .. " / " .. #F.history) or "")
    p.all:SetShown(not demo)
    K.can(p.all, not locked)
    K.tint(p.all.glyph, ui.menu == "picker" and "accent" or "muted")
    p.reload:SetShown(not demo)
    K.can(p.reload, not locked)
    p.leave:SetShown(demo)
    local ready = s and s.stats and true or false
    for k, b in pairs(p.tabs) do
        b:SetShown(ready)
        b.bg:SetShown(k == key)
        K.ink(b.caption, k == key and "text" or "muted")
    end
    p.rule:SetShown(ready)
    local fallen = ready and #s.stats.Deaths.rows or 0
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
    -- Without tabs the first-use card moves up into their place.
    if p.ready ~= ready then
        p.ready = ready
        K.put(p.body, p, 12, ready and 84 or 56)
    end
    if not section.frame then section.frame = section.create(p.body) end
    section.frame:SetShown(true)
    section.render(section.frame, s, locked)
end

-- First use, an unavailable meter and an unmatched result are different
-- states. Each keeps a way to the sample, the guides and the log settings.
local start = {}
sections.Start = start
local function action(v, x, label, run, primary)
    local w = K.measure(label, 12)+24
    local b = K.button(v, x, 126, w, 26, label, run, nil, "control")
    if primary then K.primary(b) end
    return b, x+w+8
end
function start.create(parent)
    local v = K.panel(parent, 0, 0, 796, 401, "panel", "line")
    local x
    v.caption = K.text(v, 24, 26, 748, 28, "", 18)
    v.note = K.text(v, 24, 60, 640, 52, "", 13, "secondary", "LEFT", true)
    v.try, x = action(v, 24, T("看一场示例战报","See a sample report"), F.showDemo, true)
    v.segment = action(v, 24, T("查看分段","View segment"), F.openSegment, true)
    v.browse = action(v, 24, T("全部场次","All fights"), F.findSegments, true)
    x=math.max(x,32+v.segment:GetWidth(),32+v.browse:GetWidth())
    v.guide, x = action(v, x, T("浏览首领攻略","Browse guides"), function() F.openGuide("", true) end)
    v.reload = action(v, x, T("刷新统计","Refresh"), reload)
    K.line(v, 24, 176, 748)
    K.text(v, 24, 190, 300, 20, T("战斗日志","Combat log"), 13)
    v.dot = K.block(v, 24, 221, 6, 6, "green", "ARTWORK")
    v.state = K.text(v, 36, 214, 300, 20, "", 12, "muted")
    v.logging = K.text(v, 24, 238, 640, 44, "", 12, "muted", "LEFT", true)
    v.settings = K.button(v, 24, 292, K.measure(T("日志设置","Log settings"), 12)+24, 26, T("日志设置","Log settings"),
        function() F.toggleMenu("settings") end, nil, "control")
    return v
end
function start.render(v, s, locked)
    local copy = F.copy
    local caption, note
    local unavailable = F.hint and not locked and (F.hint
        .. T("。请确认游戏已开启战斗统计，再点击「刷新统计」。",". Check the in-game damage meter, then click Refresh."))
    local candidate = s and s==F.unlinked and not unavailable and (s.preview or s.candidate)
    if s then
        -- The result of the pull is known even when its numbers are not.
        caption = s.name
        note = unavailable or s.dirty and T("脱战后更新","Updates after combat")
            or candidate and F.previewNote(candidate)
            or T("本场结果已记录，暂未可靠匹配到客户端统计分段。","Result recorded; waiting for a reliable game meter segment match.")
        if not candidate and not unavailable and not s.dirty and not F.pending then
            note=note.."\n"..T("请在「全部场次」按时长核对分段，或刷新统计。","Check durations in All fights, or refresh the meter.")
        end
    elseif locked then
        caption = T("脱战后查看战报","Reports unlock after combat")
        note = T("战斗中不读取统计。脱战后将自动更新，你可以先查看首领攻略。","Stats pause during combat and refresh when it ends. You can still open the boss guides.")
    elseif unavailable then
        caption = T("暂时无法读取战报","Reports unavailable")
        note = unavailable
    else
        caption = T("等待第一场战斗","Ready for your first fight")
        note = T("打完一场首领战并脱战后，查看团队表现、个人技能和阵亡经过。","Finish a boss fight and leave combat to see team results, spell breakdowns and death recaps.")
    end
    v.caption:SetText(caption)
    v.note:SetText(note)
    local browse = s and s==F.unlinked and not unavailable and not candidate and #F.history>1
    v.try:SetShown(not F.demo and not candidate and not browse)
    v.browse:SetShown(browse and true or false)
    K.can(v.browse, browse and not locked)
    v.segment:SetShown(candidate and true or false)
    K.can(v.segment, candidate and not locked)
    K.can(v.reload, not locked and not F.demo)
    local logging, advanced = F.logging(), F.advanced()
    local tone = logging and advanced and "green" or ((logging or F.suppressed or logging == nil) and "gold" or "faint")
    K.fill(v.dot, tone)
    K.say(v.state, F.logLabel(), tone == "faint" and "muted" or tone)
    v.logging:SetText(logging and not advanced and T("正在记录基础日志。要回看站位，请在系统设置中开启高级战斗日志。",
        "Basic logging is active. Enable Advanced Combat Logging in System settings for position replays.")
        or logging and not F.db.auto and T("当前正在记录。副本自动记录已关闭，下次进本请手动确认记录状态。",
        "Logging is active. Auto logging is off, so check the log again when you enter another instance.")
        or not F.db.auto and copy.manual
        or F.suppressed and logging == false and T("本次副本记录已暂停。脱战后在日志设置里恢复，或输入 /fl log on。",
        "Logging is paused. Resume in Log settings after combat or use /fl log on.")
        or advanced and copy.automatic
        or T("已开启副本自动记录。要回看站位，请在游戏系统设置中开启高级战斗日志。",
        "Instance logging is enabled. Turn on Advanced Combat Logging in System settings for position replays."))
    K.status(locked and K.source(s, true) or T("点击上方日志状态可调整自动记录。进入副本后用 /fl status 核对。",
        "Click the log status for settings. Use /fl status inside an instance to check logging."), "")
end

-- The overview answers the first questions after a pull on one screen:
-- who did what, what is worth checking, and who fell.
local overview = {}
sections.Overview = overview
local function heading(v, x, y, w, run)
    local h = K.button(v, x, y, w, 20, "", run, nil, "plain")
    h.wide = w
    K.put(h.caption, h, 0, 0, w-120, 20)
    h.caption:SetJustifyH("LEFT")
    K.ink(h.caption, "secondary")
    h.figure = K.text(h, w-134, 0, 120, 20, "", 12, "muted", "RIGHT")
    K.glyph(h, "next", w-10, 5, 10, "faint")
    h.rule = K.line(v, x, y+19, w)
    h.note = K.text(v, x+4, y+24, w-8, 34, "", 12, "faint", "LEFT", true)
    return h
end
local function move(v, h, x, y)
    K.put(h, v, x, y)
    K.put(h.rule, v, x, y+19)
    K.put(h.note, v, x+4, y+24)
end
-- The figure is as wide as it needs; the title keeps what is left. A long
-- figure falls back to its short form before the title is cut.
local function caption(h, label, figure, key, short)
    if short and K.measure(label, 12)+K.measure(figure, 12)+26 > h.wide then figure = short end
    local span = math.min(K.measure(figure, 12)+2, h.wide-60)
    K.put(h.figure, h, h.wide-14-span, 0, span, 20)
    K.say(h.figure, figure, key or "muted")
    K.put(h.caption, h, 0, 0, h.wide-22-span, 20)
    h.caption:SetText(label)
end
local function members(v, x, y, w, count, cols, tab, variant)
    local c = {rows={}, head=heading(v, x, y, w, function() K.jump(tab, nil, variant) end)}
    for i = 1, count do
        c.rows[i] = K.memberRow(v, x, y+20+(i-1)*20, w, 20, cols, function(b)
            if b.row then K.jump(tab, b.row, variant) end
        end)
    end
    return c
end
function overview.create(parent)
    local v = K.frame("Frame", parent, 0, 0, 796, 373)
    v.strip = K.panel(v, 0, 0, 796, 30, "panel", "line")
    v.tone = K.block(v.strip, 1, 1, 3, 28, "accent", "ARTWORK")
    v.headline = K.elide(K.text(v.strip, 14, 0, 600, 30, "", 13))
    v.more = K.link(v.strip, 0, 4, 22, T("看阵亡经过","Open deaths"), function() K.jump("Deaths") end)
    K.put(v.more, v.strip, 786-v.more:GetWidth(), 4)
    v.headline:SetWidth(760-v.more:GetWidth())
    v.damage = members(v, 0, 38, 292, 15, {{204, 44}, {250, 40, "secondary"}}, "DamageDone")
    v.remaining = K.text(v, 0, 358, 292, 15, "", 12, "faint")
    K.wheel(v, function(delta)
        local total = #K.rows(F.current, "DamageDone")
        local target = K.clamp((ui.overviewOffset or 0)+delta*3, 15, total)
        if target == ui.overviewOffset then return end
        ui.overviewOffset = target
        F.draw()
    end)
    v.healing = members(v, 304, 38, 250, 7, {{162, 44}, {208, 40, "secondary"}}, "HealingDone")
    v.avoid = members(v, 304, 210, 250, 7, {{196, 52}}, "DamageTaken", "AvoidableDamageTaken")
    v.avoid.head.tip = T("由游戏标注为可规避。请核对当时的站位、分摊和控制效果。","Flagged by the game. Check position, soaks and crowd control.")
    v.interrupts = members(v, 566, 38, 230, 3, {{176, 52}}, "Actions")
    v.dispels = members(v, 566, 124, 230, 3, {{176, 52}}, "Actions")
    v.checks = {rows={}, head=heading(v, 566, 210, 230, function() K.jump("Actions") end)}
    for i = 1, 2 do
        local b = K.button(v, 566, 230+(i-1)*26, 230, 26, "", function() K.jump("Actions") end, nil, "plain")
        b.icon = K.icon(b, 2, 5, 16)
        b.name = K.elide(K.text(b, 24, 0, 150, 26, "", 12, "gold"))
        b.count = K.text(b, 176, 0, 52, 26, "", 12, "text", "RIGHT")
        b.tipSide = "ANCHOR_LEFT"
        v.checks.rows[i] = b
    end
    v.deaths = {rows={}, head=heading(v, 566, 288, 230, function() K.jump("Deaths") end)}
    for i = 1, 7 do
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
    return v
end
local function fill(c, s, key, offset, exact)
    local data = s.stats[key]
    local rows, rate = data.rows, K.rate(key, data)
    local top = 0
    for _, row in ipairs(rows) do top = math.max(top, K.value(row, rate) or 0) end
    for i, b in ipairs(c.rows) do
        local n = offset+i
        local row = rows[n]
        b.row = row
        b:SetShown(row ~= nil)
        if row then
            K.paintMember(b, s, row, n, K.value(row, rate), top)
            b.cells[1]:SetText(exact and F.whole(row.amount) or fmt(row.amount))
            if b.cells[2] then b.cells[2]:SetText(rate and fmt(row.rate) or "") end
            b.tip = F.displayName(s, row) .. "\n" .. F.metric[key].label .. "  " .. row.amount
        end
    end
    c.head.note:SetText(#rows > 0 and "" or (data.known and T("本场没有此类记录。","No entries for this metric.")
        or T("客户端未提供此项统计","Metric unavailable")))
    return data, rows
end
local function title(c, s, key, counted)
    local data, meta = s.stats[key], F.metric[key]
    local total, d = K.total(s, key), s.duration and s.duration > 0 and s.duration
    local figure = "—"
    if counted then
        if total then figure = string.format(T("成功 %d 次","%d successful"), total) end
    elseif total and meta.rate then
        figure = d and (T("团队","Team ") .. meta.rate .. "  " .. fmt(total/d)) or fmt(total)
    elseif total then figure = fmt(total) end
    caption(c.head, meta.label .. (data.known and data.partial and T("  部分数据","  Partial") or ""), figure)
end
function overview.render(v, s, locked)
    local r = s.review
    K.fill(v.tone, #r.group > 0 and "red" or (r.first and "gold" or "green"))
    v.headline:SetText((F.headline(s):gsub("\n", "  ·  ")))
    v.more:SetShown(#s.stats.Deaths.rows > 0)
    local _, rows = fill(v.damage, s, "DamageDone", K.clamp(ui.overviewOffset, 15, #s.stats.DamageDone.rows))
    ui.overviewOffset = K.clamp(ui.overviewOffset, 15, #rows)
    title(v.damage, s, "DamageDone")
    v.remaining:SetText(#rows > 15 and string.format(T("共 %d 人，滚动查看其余成员","%d players. Scroll for the rest."), #rows) or "")
    fill(v.healing, s, "HealingDone", 0)
    title(v.healing, s, "HealingDone")
    fill(v.avoid, s, "AvoidableDamageTaken", 0)
    title(v.avoid, s, "AvoidableDamageTaken")
    fill(v.interrupts, s, "Interrupts", 0, true)
    title(v.interrupts, s, "Interrupts", true)
    fill(v.dispels, s, "Dispels", 0, true)
    title(v.dispels, s, "Dispels", true)
    local y, shown = 210, 0
    for i, b in ipairs(v.checks.rows) do
        local entry = r.checkIndex and r.rows[r.checkIndex+i-1]
        if entry and not entry.row.check then entry = nil end
        b:SetShown(entry ~= nil)
        if entry then
            shown = shown+1
            b.icon:File(entry.row.icon)
            b.name:SetText(entry.name)
            K.say(b.count, entry.count and F.whole(entry.count) or "—", entry.count and "text" or "faint")
            b.tip = entry.label .. "  ·  " .. entry.name .. "  " .. entry.ids .. "\n" .. entry.advice
        end
    end
    v.checks.head:SetShown(shown > 0)
    v.checks.head.rule:SetShown(shown > 0)
    caption(v.checks.head, T("关键技能核对","Key casts to check"), "")
    v.checks.head.note:SetText("")
    if shown > 0 then y = y+26+shown*26 end
    local deaths = s.stats.Deaths
    move(v, v.deaths.head, 566, y)
    caption(v.deaths.head, F.metric.Deaths.label .. (deaths.known and deaths.partial and T("  部分数据","  Partial") or ""),
        deaths.known and (tostring(#deaths.rows) .. (deaths.pending and
        ("  ·  " .. deaths.pending .. T(" 待核"," pending")) or "")) or "—", #deaths.rows > 0 and "red" or "muted",
        deaths.known and tostring(#deaths.rows) or nil)
    v.deaths.head.note:SetText(#deaths.rows > 0 and "" or (deaths.known and T("本场没有此类记录。","No entries for this metric.")
        or T("客户端未提供此项统计","Metric unavailable")))
    local room = math.floor((373-y-20)/20)
    for i, b in ipairs(v.deaths.rows) do
        local row = i <= room and deaths.rows[i] or nil
        b.row = row
        b:SetShown(row ~= nil)
        if row then
            K.put(b, v, 566, y+20+(i-1)*20)
            K.say(b.time, F.time(row.time), row.unconfirmed and "gold" or "red")
            b.icon:Unit(row)
            b.name:SetText(F.displayName(s, row))
            b.cause:SetText(row.unconfirmed and T("待核实","Unconfirmed") or (row.lastHit and row.lastHit.name or ""))
            b.tip = F.displayName(s, row) .. "\n" .. F.time(row.time) .. (row.lastHit and ("  ·  " .. row.lastHit.name) or "")
        end
    end
    K.status(K.source(s, locked), F.copy.reportHint)
end
