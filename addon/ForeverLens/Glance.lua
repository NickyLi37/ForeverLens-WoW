-- The glance card: the outcome of a boss pull in one look, then it leaves.
-- It never opens for trash, never during combat, and never over the panel.
local _, F = ...
if not F.active then return end
local T, K, ui, fmt = F.T, F.kit, F.ui, F.fmt
local W, H, token = 300, 258, 0
ui.glanceMode = "DamageDone"

local function hide()
    if ui.glance then ui.glance:Hide() end
end
F.hideGlance = hide
-- Timers only ever hide the card. Nothing reopens it but a new pull.
local function arm(seconds)
    token = token+1
    local mine = token
    C_Timer.After(seconds, function()
        local card = ui.glance
        if mine ~= token or not card or not card:IsShown() then return end
        -- Reading it counts as using it. Look again in a few seconds.
        if F.call(card.IsMouseOver, card) then arm(5) else card:Hide() end
    end)
end
function F.placeGlance()
    local card, db = ui.glance, F.db
    if not card then return end
    local scale = math.max(.01, math.min(db.scale or 1, (UIParent:GetWidth()-22)/W, (UIParent:GetHeight()-22)/H))
    card:SetScale(scale)
    card:ClearAllPoints()
    local reachX = math.max(0, (UIParent:GetWidth()/scale-W)/2-2)
    local reachY = math.max(0, (UIParent:GetHeight()/scale-H)/2-2)
    -- Until it is dragged somewhere, the card sits at the right edge, clear of the middle.
    card:SetPoint("CENTER", UIParent, "CENTER", math.max(-reachX, math.min(reachX, db.glanceX or reachX-24)),
        math.max(-reachY, math.min(reachY, db.glanceY or 40)))
    K.rescale()
end
local function expand(tab, row)
    if F.unlinked and F.current==F.unlinked and not F.hint and not F.current.preview
        and not F.current.candidate and #F.history>1 then
        F.findSegments()
        return
    end
    if F.current and (F.current.preview or F.current.candidate) then F.openSegment() end
    local s = F.current
    F.open(tab)
    if row and F.current == s then K.jump(tab, row) end
end
local function create()
    local c = CreateFrame("Frame", "ForeverLensGlance", UIParent)
    ui.glance = c
    c:Hide()
    c:SetSize(W, H)
    c:SetFrameStrata("MEDIUM")
    c:SetClampedToScreen(true)
    c:SetMovable(true)
    c:EnableMouse(true)
    c:RegisterForDrag("LeftButton")
    c:SetScript("OnDragStart", function(self) self:StartMoving() end)
    c:SetScript("OnDragStop", function(self)
        self:StopMovingOrSizing()
        local x, y = self:GetCenter()
        local cx, cy = UIParent:GetCenter()
        if x and cx then F.db.glanceX, F.db.glanceY = x-cx/self:GetScale(), y-cy/self:GetScale() end
    end)
    c:SetScript("OnHide", function()
        token = token+1
        K.syncTip()
    end)
    K.block(c, 0, 0, W, H, "panel")
    K.edge(c, W, H, "line", "ARTWORK")
    c.face = K.icon(c, 8, 8, 20)
    c.name = K.elide(K.text(c, 34, 4, 150, 16, "", 13))
    c.zone = K.elide(K.text(c, 34, 20, 150, 14, "", 12, "muted"))
    c.result = K.text(c, 186, 4, 86, 16, "", 12, "muted", "RIGHT")
    c.length = K.text(c, 186, 20, 86, 14, "", 12, "muted", "RIGHT")
    c.close = K.iconButton(c, W-22, 2, 18, "close", hide, T("关闭","Close"))
    c.close.tipSide = "ANCHOR_LEFT"
    K.line(c, 1, 36, W-2)
    c.tone = K.block(c, 1, 37, 3, 34, "accent", "ARTWORK")
    c.headline = K.elide(K.text(c, 12, 38, 278, 32, "", 12, "text", "LEFT", true))
    K.line(c, 1, 71, W-2)
    c.modes = K.segment(c, 10, 75, 22, {F.metric.DamageDone.label, F.metric.HealingDone.label}, function(i)
        ui.glanceMode = i == 2 and "HealingDone" or "DamageDone"
        F.draw()
    end, 14)
    c.figure = K.text(c, 130, 75, 160, 22, "", 12, "muted", "RIGHT")
    c.rows = {}
    for i = 1, 5 do
        c.rows[i] = K.memberRow(c, 8, 100+(i-1)*20, 284, 20, {{196, 44}, {242, 40, "secondary"}}, function(b)
            if b.row then expand(ui.glanceMode, b.row) end
        end)
    end
    c.waiting = K.text(c, 16, 104, 268, 90, "", 12, "muted", "CENTER", true)
    c.rule = K.line(c, 1, 200, W-2)
    c.counts = K.text(c, 10, 201, 280, 34, "", 12, "secondary", "LEFT", true)
    K.line(c, 1, 235, W-2)
    c.open = K.link(c, 10, 237, 20, T("展开战报","Open the report"), function() expand("Overview") end)
    c.loot = K.link(c, 0, 237, 20, T("看掉落","See loot"), function()
        local boss = F.bossFor(F.current)
        hide()
        F.openJournal("loot", boss, boss and boss.zone)
    end)
    K.put(c.loot, c, W-10-c.loot:GetWidth(), 237)
    local fade = T("15 秒后自动收起","Closes in 15 seconds")
    local span = K.measure(fade, 12)+2
    c.fade = K.text(c, 290-span, 237, span, 20, fade, 12, "faint", "RIGHT")
    -- The reminder gives way when the link beside it needs the room.
    c.roomy = 18+c.open:GetWidth() <= 290-span
    F.placeGlance()
end
local function wanted(p)
    local mode = F.db.glance
    return mode == "boss" or (mode == "wipe" and p.result == "wipe")
end
-- Sessions asks before it decides whether a fresh segment is worth reading now.
function F.glanceWanted(p)
    return p and p.encounter and wanted(p) and not (ui.root and ui.root:IsShown()) or false
end
function F.glance(p)
    if not F.glanceWanted(p) or F.locked() then return end
    if not ui.glance then create() end
    ui.glanceMode, ui.glanceReady = "DamageDone", nil
    ui.glance:Show()
    arm(15)
end
function F.drawGlance()
    local c = ui.glance
    if not c or not c:IsShown() then return end
    K.retheme()
    local s = F.current
    if not s or F.demo or F.locked() then c:Hide(); return end
    local preview=s.preview
    s=preview or s
    local boss, zone = F.bossFor(s), F.instFor(s)
    c.face:Boss(boss)
    c.name:SetText(preview and T("当前统计 · 未关联","Current meter · Unlinked") or s.name or "")
    c.zone:SetText(zone and zone.name or "")
    local result, tone = F.outcome(s)
    local length = F.time(s.duration)
    local span = math.max(K.measure(result, 12), K.measure(length, 12))+2
    K.put(c.result, c, 272-span, 4, span, 16)
    K.say(c.result, result, tone)
    K.put(c.length, c, 272-span, 20, span, 14)
    c.length:SetText(length)
    K.put(c.name, c, 34, 4, 230-span, 16)
    K.put(c.zone, c, 34, 20, 230-span, 14)
    local ready = s.stats and true or false
    -- The countdown starts again once, when late numbers arrive.
    if ready and ui.glanceReady == false then arm(15) end
    ui.glanceReady = ready
    for _, part in ipairs({c.modes, c.figure, c.counts, c.rule}) do part:SetShown(ready) end
    c.waiting:SetShown(not ready)
    c.loot:SetShown(ready and s.result == "kill" and boss ~= nil)
    c.fade:SetShown(c.roomy and not (ready and s.result == "kill" and boss ~= nil))
    if not ready then
        for _, b in ipairs(c.rows) do b:SetShown(false) end
        K.fill(c.tone, "gold")
        c.headline:SetText(s.candidate and T("查看分段","View segment") or (F.pending or s.dirty)
            and T("正在等客户端给出战后统计","Waiting for the game's post-combat stats") or T("全部场次","All fights"))
        c.waiting:SetText(F.hint or s.candidate and F.previewNote(s.candidate)
            or (F.pending or s.dirty) and T("脱战后几秒内到达。届时这里会列出前五名、打断、驱散与阵亡。",
            "They arrive a few seconds after combat. The top five, interrupts, dispels and deaths will be listed here.")
            or T("请在「全部场次」按时长核对分段，或刷新统计。","Check durations in All fights, or refresh the meter."))
        return
    end
    local r = s.review
    K.fill(c.tone, #r.group > 0 and "red" or (r.first and "gold" or "green"))
    c.headline:SetText(F.headline(s))
    local key = ui.glanceMode
    K.choose(c.modes, key == "HealingDone" and 2 or 1)
    local data, meta = s.stats[key], F.metric[key]
    local rows, rate = data.rows, K.rate(key, data)
    local total, d = K.total(s, key), s.duration and s.duration > 0 and s.duration
    local figure = total and d and (T("团队","Team ") .. meta.rate .. "  " .. fmt(total/d)) or ""
    if K.measure(figure, 12)+2 > 272-c.modes.width then figure = meta.rate .. "  " .. fmt(total/d) end
    span = K.measure(figure, 12)+2
    K.put(c.figure, c, 290-span, 75, span, 22)
    c.figure:SetText(figure)
    local top, mine = 0, nil
    for i, row in ipairs(rows) do
        top = math.max(top, K.value(row, rate) or 0)
        if row.mine and not mine then mine = i end
    end
    for i, b in ipairs(c.rows) do
        -- Your own line takes the last place when you are not in the top five.
        local n = i == 5 and mine and mine > 5 and mine or i
        local row = rows[n]
        b.row = row
        b:SetShown(row ~= nil)
        if row then
            K.paintMember(b, s, row, n, K.value(row, rate), top, false)
            b.cells[1]:SetText(fmt(row.amount))
            b.cells[2]:SetText(rate and fmt(row.rate) or "")
            b.tip = F.displayName(s, row) .. "\n" .. meta.label .. "  " .. row.amount
        end
    end
    c.waiting:SetShown(#rows == 0)
    if #rows == 0 then
        c.waiting:SetText(data.known and T("本场没有此类记录。","No entries for this metric.") or T("客户端未提供此项统计","Metric unavailable"))
    end
    local function count(name, exact)
        local value = K.total(s, name)
        return F.metric[name].label .. " " .. (value and (exact and F.whole(value) or fmt(value)) or "—")
    end
    local deaths = s.stats.Deaths
    -- One line when the four counts fit, two when the labels are long.
    local lines, line = {}, ""
    for _, cell in ipairs({count("Interrupts", true), count("Dispels", true),
        F.metric.Deaths.label .. " " .. (deaths.known and #deaths.rows or "—"), count("AvoidableDamageTaken")}) do
        local joined = line == "" and cell or (line .. "  ·  " .. cell)
        if line ~= "" and K.measure(joined, 12) > 278 then
            lines[#lines+1] = line
            line = cell
        else line = joined end
    end
    lines[#lines+1] = line
    c.counts:SetText(table.concat(lines, "\n"))
end
