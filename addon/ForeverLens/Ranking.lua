-- Ranking pages: the whole roster on the left, one member's breakdown on the
-- right. Spell details are read from the client for the selected member only.
local _, F = ...
if not F.active then return end
local T, K, ui, fmt = F.T, F.kit, F.ui, F.fmt
local ranking = {}
F.sections.Ranking = ranking
local pool, spellRows = math.floor((K.bodyTall-20)/20), 10
local others = {"DamageDone", "HealingDone", "DamageTaken", "Deaths"}
local tones = {HealingDone="green", Absorbs="green", DamageTaken="red", AvoidableDamageTaken="red"}

local function choose(b)
    if not b.row then return end
    ui.selected, ui.offsetR = b.index, 0
    K.remember(b.row)
    F.draw()
end
function ranking.create(parent)
    local v = K.frame("Frame", parent, 0, 0, 796, K.bodyTall)
    v.heading = K.text(v, 48, 0, 216, 18, "", 12, "faint")
    K.text(v, 268, 0, 64, 18, T("占比","Share"), 12, "faint", "RIGHT")
    K.text(v, 336, 0, 52, 18, T("总量","Total"), 12, "faint", "RIGHT")
    v.per = K.text(v, 388, 0, 48, 18, "", 12, "faint", "RIGHT")
    K.line(v, 0, 19, 440)
    v.rows = {}
    for i = 1, pool do
        v.rows[i] = K.memberRow(v, 0, 20+(i-1)*20, 436, 20, {{286, 46, "secondary"}, {336, 52}, {388, 48}}, choose)
    end
    v.visible = pool
    v.thumb = K.thumb(v, 437, 20, pool*20)
    v.empty = K.text(v, 0, 28, 436, 42, "", 12, "muted", "LEFT", true)
    K.wheel(v, function(delta)
        local target = K.clamp(ui.offset+delta*3, v.visible, #K.rows(F.current, K.metricKey()))
        if target == ui.offset then return end
        ui.offset = target
        F.draw()
    end)
    local d = K.panel(v, 452, 0, 344, K.bodyTall, "panel")
    v.detail = d
    d.icon = K.icon(d, 12, 10, 34)
    d.name = K.elide(K.text(d, 54, 8, 180, 20, "", 15))
    d.sub = K.text(d, 54, 28, 190, 16, "", 12, "muted")
    d.figure = K.text(d, 230, 8, 102, 20, "", 17, "text", "RIGHT")
    d.unit = K.text(d, 190, 28, 142, 16, "", 12, "muted", "RIGHT")
    K.line(d, 0, 54, 344)
    d.rows = {}
    for i = 1, spellRows do
        local b = K.button(d, 8, 60+(i-1)*27, 328, 27, "", nil, nil, "plain")
        b.icon = K.icon(b, 4, 4, 19)
        b.name = K.elide(K.text(b, 30, 1, 194, 17, "", 12))
        b.track = K.block(b, 30, 20, 194, 3, "hair", "BORDER")
        b.bar = K.block(b, 30, 20, 194, 3, "power", "ARTWORK")
        b.share = K.text(b, 226, 0, 46, 27, "", 12, "muted", "RIGHT")
        b.total = K.text(b, 274, 0, 50, 27, "", 12, "text", "RIGHT")
        b.tipSide = "ANCHOR_LEFT"
        d.rows[i] = b
    end
    d.thumb = K.thumb(d, 338, 60, spellRows*27)
    d.empty = K.text(d, 12, 66, 320, 24, "", 12, "muted")
    d.note = K.text(d, 12, 0, 320, 46, "", 12, "secondary", "LEFT", true)
    d.death = K.link(d, 12, 0, 20, "", function(self)
        if self.row then K.jump("Deaths", self.row) end
    end, nil, "red")
    d.cells = {}
    for i, target in ipairs(others) do
        local b = K.button(d, 10+(i-1)*82, K.bodyTall-48, 78, 40, "", function(self)
            if self.row then K.jump(target, self.row) end
        end, nil, "control")
        b.heading = K.text(b, 2, 3, 74, 16, "", 12, "muted", "CENTER")
        K.put(b.caption, b, 2, 19, 74, 18)
        K.font(b.caption, 13)
        b.tipSide = "ANCHOR_LEFT"
        d.cells[target] = b
    end
    K.wheel(d, function(delta)
        local target = K.clamp(ui.offsetR+delta*2, d.visible or spellRows, d.total or 0)
        if target == ui.offsetR then return end
        ui.offsetR = target
        F.draw()
    end)
    return v
end
local function detail(d, s, key, row, rank, total, rate)
    d:SetShown(row ~= nil)
    if not row then return end
    local meta = F.metric[key]
    d.icon:Unit(row)
    -- The figures on the right take what they need. The name and rank share the rest.
    local figure = fmt(K.value(row, rate))
    local span = K.measure(figure, 17)+2
    K.put(d.figure, d, 332-span, 6, span, 22)
    d.figure:SetText(figure)
    K.put(d.name, d, 54, 8, 270-span, 20)
    K.say(d.name, F.displayName(s, row), "text")
    local unit = rate and (rate .. "  ·  " .. fmt(row.amount)) or meta.label
    span = K.measure(unit, 12)+2
    K.put(d.unit, d, 332-span, 28, span, 16)
    d.unit:SetText(unit)
    local share = total and total > 0 and string.format("%.1f%%", 100*row.amount/total)
    K.put(d.sub, d, 54, 28, 270-span, 16)
    d.sub:SetText("#" .. rank .. (share and "  ·  " .. share or ""))

    -- From the bottom up: the same member elsewhere, the death, advice for an
    -- avoidable hit. The spells take whatever height is left.
    for _, target in ipairs(others) do d.cells[target]:SetShown(not row.enemy) end
    for _, target in ipairs(not row.enemy and others or {}) do
        local cell, metric = d.cells[target], s.stats[target]
        local unit, current = K.rate(target, metric), key == target
        -- The same reading as in the table of a small group: 0 is known, a dash is not.
        local found, count = K.own(metric, row.person)
        -- Two sources with one identity: neither is this member's figure for certain.
        if target ~= "Deaths" and (count or 0) > 1 then found, count = nil, nil end
        local value = count
        if current then value = K.value(row, rate)
        elseif found and target ~= "Deaths" then value = K.value(found, unit) end
        cell.row = not current and count and found or nil
        cell:SetEnabled(cell.row ~= nil)
        if not cell.row then K.leave(cell) end
        cell.heading:SetText(unit or F.metric[target].label)
        K.ink(cell.heading, (current or cell.row) and "muted" or "faint")
        K.say(cell.caption, fmt(value), current and "accent" or ((value or 0) > 0 and "text" or "faint"))
        K.edgeInk(cell, current and "accent" or (cell.row and "line" or "hair"))
    end
    local floor, death = K.bodyTall-(row.enemy and 8 or 56), nil
    for _, source in ipairs(not row.enemy and s.stats.Deaths.rows or {}) do
        -- A certain death before one that may be feigned.
        if row.person and source.person == row.person and (not death or death.unconfirmed and not source.unconfirmed) then
            death = source
        end
    end
    d.death.row = death
    d.death:SetShown(death ~= nil)
    if death then
        floor = floor-22
        local open = death.unconfirmed
        K.relabel(d.death, F.time(death.time) .. (open and T(" 待核实"," Unconfirmed") or T(" 阵亡"," · Died"))
            .. (not open and death.lastHit and ("  ·  " .. death.lastHit.name) or ""), 320)
        K.ink(d.death.caption, open and "gold" or "red")
        K.tint(d.death.glyph, open and "gold" or "red")
        K.put(d.death, d, 12, floor)
    end
    local list = F.details(s, key, row)
    local tip = key == "AvoidableDamageTaken" and F.advice(s, list[1] and list[1].spell) or nil
    if row.enemy and #list > 0 then
        tip = row.byUnit and T("按伤害来源统计","Damage by source") or T("按技能统计","Damage by ability")
        if row.partial or row.conflictingSpells then tip = tip .. "  ·  " .. T("部分数据","Partial") end
    end
    d.note:SetShown(tip ~= nil)
    if tip then
        local tall = K.fit(d.note, tip, 320, 12)
        floor = floor-tall-6
        K.put(d.note, d, 12, floor, 320, tall)
    end
    -- What the listed spells leave open gets a line of its own, so the shares add up.
    if row.spellSubtotal then
        local shown = {}
        for i, e in ipairs(list) do shown[i] = e end
        shown[#shown+1] = {name=T("其他","Other"), amount=row.amount-row.spellSubtotal, rest=true}
        list = shown
    end
    local visible = math.min(spellRows, math.floor((floor-64)/27))
    d.visible, d.total = visible, #list
    ui.offsetR = K.clamp(ui.offsetR, visible, #list)
    for i, b in ipairs(d.rows) do
        local e = i <= visible and list[ui.offsetR+i] or nil
        b:SetShown(e ~= nil)
        if e then
            b.icon:SetShown(not e.rest)
            if e.contributor then b.icon:Unit(e) elseif not e.rest then b.icon:File(e.icon) end
            K.say(b.name, F.spellLabel(s, e), e.rest and "muted" or "text")
            local measured = not row.conflictingSpells and row.amount > 0 and e.amount and e.amount > 0 or false
            b.track:SetShown(measured)
            b.bar:SetShown(measured)
            if measured then
                K.fill(b.bar, e.rest and "line" or tones[key] or "power")
                b.bar:SetWidth(math.max(1, 194*math.min(1, e.amount/row.amount)))
            end
            b.share:SetText(measured and string.format("%.1f%%", e.amount/row.amount*100) or "")
            b.total:SetText(fmt(e.amount))
            b.tip = F.spellLabel(s, e) .. (e.spell and "  #" .. e.spell or "") .. "\n" .. e.amount
        end
    end
    d.thumb.h = visible*27
    d.thumb.track:SetHeight(visible*27)
    K.slide(d.thumb, ui.offsetR, visible, #list)
    d.empty:SetText(#list > 0 and "" or (F.locked() and T("脱战后更新","Updates after combat") or T("无明细","No details")))
end
function ranking.render(v, s, locked)
    local key = K.metricKey()
    local meta, data = F.metric[key], s.stats[key]
    local rows = data.rows
    -- A party gets rows twice as tall. A raid fills the column as it is.
    local tall = #rows <= 9 and 40 or (#rows <= 12 and 30 or 20)
    local visible = math.floor(pool*20/tall)
    v.visible = visible
    K.restore(rows)
    K.reveal(visible, #rows)
    local total, rate = K.total(s, key), K.rate(key, data)
    if key == "EnemyDamageTaken" then
        local label = T("怪物承伤","Enemies")
        v.heading:SetText(label .. (total and "  ·  " .. fmt(total) or data.partial and "  ·  " .. T("部分数据","Partial") or ""))
    else v.heading:SetText(T("成员","Member")) end
    v.per:SetText(rate or "")
    local top = 0
    for _, row in ipairs(rows) do top = math.max(top, K.value(row, rate) or 0) end
    for i, b in ipairs(v.rows) do
        local n = ui.offset+i
        local row = i <= visible and rows[n] or nil
        b.row, b.index = row, n
        b:SetShown(row ~= nil)
        if row then
            K.put(b, v, 0, 20+(i-1)*tall)
            b:Fit(tall)
            K.paintMember(b, s, row, n, K.value(row, rate), top, n == ui.selected)
            b.cells[1]:SetText(total and total > 0 and string.format("%.1f%%", 100*row.amount/total) or "—")
            b.cells[2]:SetText(fmt(row.amount))
            b.cells[3]:SetText(rate and fmt(row.rate) or "")
            b.tip = F.displayName(s, row) .. "\n" .. meta.label .. "  " .. row.amount
        end
    end
    K.slide(v.thumb, ui.offset, visible, #rows)
    v.empty:SetText(#rows > 0 and "" or key == "EnemyDamageTaken"
        and T("游戏未提供这场的怪物承伤，可用桌面端查看日志。","No enemy data for this fight. Check the desktop log.") or K.nothing(data))
    detail(v.detail, s, key, rows[ui.selected], ui.selected, total, rate)
end
