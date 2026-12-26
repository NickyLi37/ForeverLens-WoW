-- The glance card: the outcome of a boss pull in one look, then it leaves.
-- It never opens for trash, never during combat, and never over the panel.
local _, F = ...
if not F.active then return end
local T, K, ui, fmt = F.T, F.kit, F.ui, F.fmt
local W, H, token = 300, 276, 0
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
    c:SetScript("OnHide", K.syncTip)
    K.block(c, 0, 0, W, H, "panel")
    K.edge(c, W, H, "line", "ARTWORK")
    c.scene = K.scene(c, 60, 1, 239, 42, .8)
    c.face = K.icon(c, 8, 6, 32)
    c.name = K.elide(K.text(c, 48, 5, 150, 18, "", 15))
    c.zone = K.elide(K.text(c, 48, 24, 226, 15, "", 12, "secondary"))
    c.mana = K.button(c, 194, 23, 100, 19, T("我的回蓝","My mana"), function()
        if not c.personal then return end
        F.personalMana.selected,F.personalMana.auto=c.personal,true
        F.open("mana")
    end, nil, "plain")
    K.ink(c.mana.caption,"power")
    c.result = K.pill(c, 0, 6, 16)
    c.close = K.iconButton(c, W-22, 2, 18, "close", hide)
    c.tone = K.block(c, 1, 44, 3, 34, "accent", "ARTWORK")
    c.wash = K.block(c, 4, 44, 200, 34, nil, "BORDER")
    c.headline = K.elide(K.text(c, 12, 45, 278, 32, "", 12, "text", "LEFT", true))
    c.modes = K.segment(c, 8, 84, 22, {F.metric.DamageDone.label, F.metric.HealingDone.label}, function(i)
        ui.glanceMode = i == 2 and "HealingDone" or "DamageDone"
        F.draw()
    end, 14)
    c.figure = K.text(c, 130, 84, 160, 22, "", 13, "text", "RIGHT")
    c.rows = {}
    for i = 1, 5 do
        c.rows[i] = K.memberRow(c, 8, 108+(i-1)*20, 284, 20, {{190, 44, "muted"}, {238, 44}}, function(b)
            if b.row then expand(ui.glanceMode, b.row) end
        end)
    end
    c.waiting = K.text(c, 16, 110, 268, 84, "", 12, "muted", "CENTER", true)
    c.rule = K.line(c, 1, 211, W-2)
    c.tiles = {}
    for i, item in ipairs({{"Interrupts","Actions"},{"Dispels","Actions"},{"Deaths","Deaths"},{"AvoidableDamageTaken","DamageTaken"}}) do
        c.tiles[i] = K.tile(c, 4+(i-1)*73, 213, 72, 36, F.metric[item[1]].label, function() expand(item[2]) end)
        c.tiles[i].back:Hide()
        c.tiles[i].key = item[1]
    end
    K.line(c, 1, 249, W-2)
    c.open = K.button(c, 1, 250, W-2, 25, T("展开战报","Open the report"), function() expand("Overview") end, nil, "plain")
    c.half = K.line(c, W/2, 250, 25, true)
    c.loot = K.button(c, W/2, 250, W/2-1, 25, T("看掉落","See loot"), function()
        local boss = F.bossFor(F.current)
        hide()
        F.openJournal("loot", boss, boss and boss.zone)
    end, nil, "plain")
    for _, b in ipairs({c.open, c.loot}) do K.ink(b.caption, "accent") end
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
    ui.glance.personal=p.personal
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
    c.face:Boss(boss, s)
    c.name:SetText(preview and T("未对上的分段","Unmatched segment") or s.name or "")
    K.paintScene(c.scene, zone)
    K.fade(c.scene.veil, "panel", .9, 0, true)
    local result, tone = F.outcome(s)
    local wide = result ~= "" and K.measure(result, 12)+12 or 0
    c.result:SetShown(result ~= "")
    local span = math.min(K.measure(c.name:GetText(), 15)+4, 218-wide)
    K.put(c.name, c, 48, 5, span, 18)
    K.paintPill(c.result, result, tone, true)
    K.put(c.result, c, 56+span, 6)
    c.mana:SetShown(c.personal~=nil)
    if c.personal then
        local mw = math.min(110, K.measure(c.mana.caption:GetText(), 12)+14)
        K.resize(c.mana, mw, 19)
        K.put(c.mana, c, W-6-mw, 23)
        K.put(c.mana.caption, c.mana, 4, 0, mw-8, 19)
        K.put(c.zone, c, 48, 24, W-58-mw, 15)
    else
        K.put(c.zone, c, 48, 24, 244, 15)
    end
    c.zone:SetText((zone and zone.name .. "  ·  " or "") .. F.time(s.duration))
    local ready = s.stats and true or false
    -- The countdown starts again once, when late numbers arrive.
    if ready and ui.glanceReady == false then arm(15) end
    ui.glanceReady = ready
    for _, part in ipairs({c.modes, c.figure, c.rule, c.tiles[1], c.tiles[2], c.tiles[3], c.tiles[4]}) do part:SetShown(ready) end
    c.waiting:SetShown(not ready)
    -- Loot matters after a kill. Otherwise one button takes the whole foot.
    local loot = F.moduleEnabled("loot") and ready and s.result == "kill" and boss ~= nil and (boss.guide ~= nil or not F.journalImpl)
    c.loot:SetShown(loot)
    c.half:SetShown(loot)
    K.resize(c.open, (loot and W/2 or W)-2, 25)
    K.put(c.open.caption, c.open, 4, 0, (loot and W/2 or W)-10, 25)
    if not ready then
        for _, b in ipairs(c.rows) do b:SetShown(false) end
        local waits = F.pending or s.dirty
        K.fill(c.tone, "gold")
        K.fade(c.wash, "gold", .16, 0)
        local off = F.hint and T("读不到伤害统计","Damage meter unavailable")
        c.headline:SetText(off or s.candidate and F.previewNote(s.candidate)
            or waits and T("正在读取统计…","Reading the meter…") or T("没有匹配到这一场的统计。","No meter segment matches this fight."))
        c.waiting:SetText(off and F.hint ~= off and F.hint or "")
        return
    end
    local ink = F.tone(s)
    K.fill(c.tone, ink)
    K.fade(c.wash, ink, .16, 0)
    c.headline:SetText(F.headline(s))
    local key = ui.glanceMode
    K.choose(c.modes, key == "HealingDone" and 2 or 1)
    local data, meta = s.stats[key], F.metric[key]
    local rows, rate = data.rows, K.rate(key, data)
    local total, d = K.total(s, key), s.duration and s.duration > 0 and s.duration
    local figure = total and d and (T("团队","Team ") .. meta.rate .. "  " .. fmt(total/d)) or ""
    if K.measure(figure, 13)+2 > 272-c.modes.width then figure = meta.rate .. "  " .. fmt(total/d) end
    span = K.measure(figure, 13)+2
    K.put(c.figure, c, 290-span, 84, span, 22)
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
        end
    end
    c.waiting:SetShown(#rows == 0)
    if #rows == 0 then c.waiting:SetText(K.nothing(data)) end
    for _, b in ipairs(c.tiles) do
        local value = K.total(s, b.key)
        local text = b.key == "Deaths" and K.fallen(s.stats.Deaths)
            or value and (b.key == "AvoidableDamageTaken" and fmt(value) or F.whole(value)) or "—"
        K.say(b.value, text, b.key == "Deaths" and text ~= "0" and text ~= "—" and "red" or "text")
    end
end
