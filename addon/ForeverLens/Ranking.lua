-- Ranking pages: the whole roster on the left, one member's breakdown on the
-- right. Spell details are read from the client for the selected member only.
local _, F = ...
if not F.active then return end
local T, K, ui, fmt = F.T, F.kit, F.ui, F.fmt
local ranking = {}
F.sections.Ranking = ranking
local visible, spellRows = 17, 6
local others = {"DamageDone", "HealingDone", "DamageTaken", "Deaths"}
local tones = {HealingDone="green", Absorbs="green", DamageTaken="red", AvoidableDamageTaken="red"}

local function choose(b)
    if not b.row then return end
    ui.selected, ui.offsetR = b.index, 0
    K.remember(b.row)
    F.draw()
end
function ranking.create(parent)
    local v = K.frame("Frame", parent, 0, 0, 796, 373)
    K.text(v, 0, 0, 16, 20, "#", 12, "faint", "RIGHT")
    K.text(v, 44, 0, 200, 20, T("成员","Member"), 12, "faint")
    K.text(v, 268, 0, 64, 20, T("占比","Share"), 12, "faint", "RIGHT")
    K.text(v, 336, 0, 52, 20, T("总量","Total"), 12, "faint", "RIGHT")
    v.per = K.text(v, 388, 0, 48, 20, "", 12, "faint", "RIGHT")
    K.line(v, 0, 19, 440)
    v.rows = {}
    for i = 1, visible do
        v.rows[i] = K.memberRow(v, 0, 20+(i-1)*20, 436, 20, {{288, 44, "secondary"}, {336, 52}, {388, 48}}, choose)
    end
    v.thumb = K.thumb(v, 437, 20, visible*20)
    v.empty = K.text(v, 20, 60, 400, 60, "", 13, "muted", "CENTER", true)
    K.wheel(v, function(delta)
        local target = K.clamp(ui.offset+delta*3, visible, #K.rows(F.current, K.metricKey()))
        if target == ui.offset then return end
        ui.offset = target
        F.draw()
    end)
    local d = K.panel(v, 452, 0, 344, 373, "panel", "line")
    v.detail = d
    d.icon = K.icon(d, 10, 10, 28)
    d.name = K.elide(K.text(d, 46, 8, 180, 18, "", 15))
    d.sub = K.text(d, 46, 27, 190, 15, "", 12, "muted")
    d.figure = K.text(d, 230, 8, 104, 18, "", 15, "text", "RIGHT")
    d.unit = K.text(d, 190, 27, 144, 15, "", 12, "muted", "RIGHT")
    K.line(d, 1, 50, 342)
    d.heading = K.text(d, 10, 54, 200, 20, T("技能构成","Spell breakdown"), 12, "secondary")
    d.rows = {}
    for i = 1, spellRows do
        local b = K.button(d, 6, 76+(i-1)*26, 328, 26, "", nil, nil, "plain")
        b.icon = K.icon(b, 4, 4, 18)
        b.name = K.elide(K.text(b, 28, 1, 196, 15, "", 12))
        b.track = K.block(b, 28, 18, 196, 4, "hair", "BORDER")
        b.bar = K.block(b, 28, 18, 196, 4, "power", "ARTWORK")
        b.share = K.text(b, 228, 0, 44, 26, "", 12, "muted", "RIGHT")
        b.total = K.text(b, 274, 0, 52, 26, "", 12, "text", "RIGHT")
        b.tipSide = "ANCHOR_LEFT"
        d.rows[i] = b
    end
    d.thumb = K.thumb(d, 338, 76, spellRows*26)
    d.empty = K.text(d, 16, 96, 312, 80, "", 12, "muted", "CENTER", true)
    d.other = K.text(d, 10, 236, 324, 18, T("这名成员的其他数据","This member elsewhere"), 12, "secondary")
    d.cells = {}
    for i, target in ipairs(others) do
        local b = K.button(d, 10+(i-1)*82, 256, 78, 38, "", function(self)
            if self.row then K.jump(target, self.row) end
        end, nil, "control")
        b.heading = K.text(b, 2, 3, 74, 15, "", 12, "muted", "CENTER")
        K.put(b.caption, b, 2, 18, 74, 17)
        K.font(b.caption, 13)
        b.tipSide = "ANCHOR_LEFT"
        d.cells[target] = b
    end
    d.death = K.link(d, 10, 298, 20, "", function(self)
        if self.row then K.jump("Deaths", self.row) end
    end, nil, "red")
    d.note = K.text(d, 10, 322, 324, 46, "", 12, "faint", "LEFT", true)
    K.wheel(d, function(delta)
        local target = K.clamp(ui.offsetR+delta*2, spellRows, d.total or 0)
        if target == ui.offsetR then return end
        ui.offsetR = target
        F.draw()
    end)
    return v
end
local function detail(d, s, key, row, rank, total, rate)
    local meta = F.metric[key]
    local list = row and F.details(s, key, row) or {}
    d.total = #list
    ui.offsetR = K.clamp(ui.offsetR, spellRows, #list)
    local shown = row ~= nil
    d.icon:SetShown(shown)
    d.other:SetShown(shown)
    d.heading:SetShown(shown)
    for i, b in ipairs(d.rows) do
        local e = list[ui.offsetR+i]
        b:SetShown(e ~= nil)
        if e then
            b.icon:File(e.icon)
            b.name:SetText(e.name)
            local measured = not row.conflictingSpells and row.amount > 0 and e.amount and e.amount > 0 or false
            b.track:SetShown(measured)
            b.bar:SetShown(measured)
            if measured then
                K.fill(b.bar, tones[key] or "power")
                b.bar:SetWidth(math.max(1, 196*math.min(1, e.amount/row.amount)))
            end
            b.share:SetText(measured and string.format("%.1f%%", e.amount/row.amount*100) or "")
            b.total:SetText(fmt(e.amount))
            b.tip = e.name .. (e.spell and "  #" .. e.spell or "") .. T("\n合计 ","\nTotal ") .. e.amount
            if e.avoidable then b.tip = b.tip .. T("\n游戏标记为可规避","\nFlagged avoidable by the game") end
        end
    end
    K.slide(d.thumb, ui.offsetR, spellRows, #list)
    if not row then
        K.put(d.name, d, 46, 8, 288, 18)
        K.say(d.name, T("如何查看","Getting started"), "gold")
        d.sub:SetText("")
        d.figure:SetText("")
        d.unit:SetText("")
        d.empty:SetText(T("点击左侧成员查看技能构成。","Select a member on the left for the spell breakdown."))
        K.put(d.note, d, 10, 322, 324, 46)
        d.note:SetText("")
        d.death:SetShown(false)
        for _, cell in pairs(d.cells) do cell:SetShown(false) end
        return
    end
    d.icon:Unit(row)
    -- The figures on the right take what they need. The name and rank share the rest.
    local figure = fmt(K.value(row, rate))
    local span = K.measure(figure, 15)+2
    K.put(d.figure, d, 334-span, 8, span, 18)
    d.figure:SetText(figure)
    K.put(d.name, d, 46, 8, 280-span, 18)
    K.say(d.name, F.displayName(s, row), "text")
    local unit = rate and (rate .. "  ·  " .. T("总量","Total") .. " " .. fmt(row.amount)) or meta.label
    span = K.measure(unit, 12)+2
    K.put(d.unit, d, 334-span, 27, span, 15)
    d.unit:SetText(unit)
    local share = total and total > 0 and string.format("%.1f%%", 100*row.amount/total)
    local place = string.format(T("第 %d 名","Rank %d"), rank)
    local sub = share and (place .. "  ·  " .. T("全队占比 ","Team share ") .. share) or place
    if share and K.measure(sub, 12) > 280-span then sub = place .. "  ·  " .. share end
    K.put(d.sub, d, 46, 27, 280-span, 15)
    d.sub:SetText(sub)
    d.empty:SetText(#list > 0 and "" or (F.locked() and T("脱战后可读取明细。","Details available after combat.") or F.copy.noDetails))
    for _, target in ipairs(others) do
        local cell, metric = d.cells[target], s.stats[target]
        local unit = K.rate(target, metric)
        local value, found
        if row.person and metric.known and not metric.partial then
            for _, source in ipairs(metric.rows) do
                if source.person == row.person then
                    if target == "Deaths" then found, value = found or source, (value or 0)+1
                    elseif found then found, value = nil, nil; break
                    else found, value = source, K.value(source, unit) end
                end
            end
        end
        local current = key == target
        cell.row = not current and found or nil
        cell:SetShown(true)
        cell:SetEnabled(cell.row ~= nil)
        cell:SetAlpha((current or cell.row) and 1 or .45)
        if not cell.row then K.leave(cell) end
        cell.heading:SetText(unit or F.metric[target].label)
        K.say(cell.caption, fmt(value), current and "accent" or (value and "text" or "faint"))
        K.edgeInk(cell, current and "accent" or "line")
        cell.tip = F.displayName(s, row) .. "   ·   " .. F.metric[target].label
            .. T("\n点击跳转到这名成员的统计。","\nClick for this member's records.")
    end
    local death
    for _, source in ipairs(s.stats.Deaths.rows) do
        if row.person and source.person == row.person then death = source; break end
    end
    d.death.row = death
    d.death:SetShown(death ~= nil)
    if death then
        K.relabel(d.death, F.time(death.time) .. T(" 阵亡"," death") .. (death.lastHit and ("  ·  " .. death.lastHit.name) or ""))
    end
    local tip, impact
    if row.conflictingSpells then
        tip = T("客户端技能分项超过个人总量，暂不计算技能占比。","Spell totals exceed the member total. Percentages are unavailable.")
    elseif row.spellSubtotal then
        tip = T("已列技能合计 ","Listed spells cover ") .. fmt(row.spellSubtotal) .. " / " .. fmt(row.amount)
            .. T("，占比按个人总量计算。"," of this member's total. Shares use the full amount.")
    elseif key == "AvoidableDamageTaken" then
        tip = F.advice(s, list[1] and list[1].spell)
            or T("由游戏标注为可规避。请核对当时的站位、分摊和控制效果。","Flagged by the game. Check position, soaks and crowd control.")
        impact = F.impact(s, key, row)
    else
        tip = T("技能构成  ·  总量与个人占比。悬停查看技能编号及数值。","Spell totals and share of this member's result. Hover for exact amounts.")
    end
    -- The note sits under the death link when there is one. The share line
    -- joins the advice while both fit; the member row's tooltip always has it.
    local top = death and 322 or 300
    local tall = impact and K.fit(d.note, impact .. "\n" .. tip, 324, 12)
    if tall and tall <= 368-top then tip = impact .. "\n" .. tip else tall = K.fit(d.note, tip, 324, 12) end
    K.put(d.note, d, 10, top, 324, math.min(tall, 368-top))
end
function ranking.render(v, s, locked)
    local key = K.metricKey()
    local meta, data = F.metric[key], s.stats[key]
    local rows = data.rows
    K.restore(rows)
    K.reveal(visible, #rows)
    local total, rate = K.total(s, key), K.rate(key, data)
    v.per:SetText(rate or "")
    local top = 0
    for _, row in ipairs(rows) do top = math.max(top, K.value(row, rate) or 0) end
    for i, b in ipairs(v.rows) do
        local n = ui.offset+i
        local row = rows[n]
        b.row, b.index = row, n
        b:SetShown(row ~= nil)
        if row then
            K.paintMember(b, s, row, n, K.value(row, rate), top, n == ui.selected)
            b.cells[1]:SetText(total and total > 0 and string.format("%.1f%%", 100*row.amount/total) or "—")
            b.cells[2]:SetText(fmt(row.amount))
            b.cells[3]:SetText(rate and fmt(row.rate) or "")
            b.tip = (row.mine and not F.db.hideNames and (F.me .. "  ·  ") or "") .. F.displayName(s, row)
                .. "\n" .. meta.label .. "  " .. row.amount
            local impact = F.impact(s, key, row)
            if impact then b.tip = b.tip .. "\n" .. impact end
        end
    end
    K.slide(v.thumb, ui.offset, visible, #rows)
    v.empty:SetText(#rows > 0 and "" or ((not data.known or data.partial)
        and T("客户端未提供完整的此项统计。","The game has not provided this metric.")
        or T("本场没有此类记录。","No entries for this metric.")))
    detail(v.detail, s, key, rows[ui.selected], ui.selected, total, rate)
    local left
    if locked then left = K.source(s, true)
    elseif not data.known then left = meta.label .. "  ·  " .. T("客户端未提供此项统计","Metric unavailable")
    elseif data.partial then
        left = meta.label .. T("  ·  可见小计 ","  ·  Visible subtotal ") .. (#rows > 0 and fmt(data.total) or "—")
            .. (data.reported and (T("  ·  客户端合计 ","  ·  Game total ") .. fmt(data.reported)) or "")
            .. T("  ·  暂不计算团队占比","  ·  Team shares unavailable")
    else left = K.source(s) end
    K.status(left, F.copy.reportHint)
end
