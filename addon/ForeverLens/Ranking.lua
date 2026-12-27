-- Ranking pages: the whole roster on the left, one member's breakdown on the right. Spell details
-- are read from the client for the chosen member only.
local _, F = ...
if not F.active then return end
local T, K, ui, fmt = F.T, F.kit, F.ui, F.fmt
local ranking = {}
F.sections.Ranking = ranking
local top, wide, pool, spellRows = 24, 440, 20, 13
-- The card of the chosen member: what it is made of, and below that the same member elsewhere.
local side, inner, first, foot = 360, 336, 70, 430
local tones = {HealingDone="green", Absorbs="green", DamageTaken="red", AvoidableDamageTaken="red"}
-- Only output has a first and a last. A number before a hit taken would read like a grade.
local ranked = {DamageDone=true, HealingDone=true, Absorbs=true}

local function choose(b)
    if not b.row then return end
    ui.selected, ui.offsetR = b.index, 0
    K.remember(b.row)
    F.draw()
end

-- One part of a figure: the name over its bar, the share and the amount.
local function fit(b, tall)
    if b.tall == tall then return end
    b.tall = tall
    local big = tall > 27
    local size, left = big and 24 or 18, big and 34 or 26
    b.icon.size = size
    b.icon:Move(0, (tall-size)/2-(big and 1 or 0))
    b.wide = 228-left
    K.font(b.name, big and 13 or 12)
    K.put(b.name, b, left, big and 5 or 1, b.wide, 17)
    K.put(b.track, b, left, big and 25 or 20, b.wide, 3)
    K.put(b.bar, b, left, big and 25 or 20, 1, 3)
    for _, cell in ipairs({b.share, b.total}) do cell:SetHeight(tall) end
    for _, part in ipairs({b, b.hover}) do part:SetHeight(tall) end
end
local function part(d)
    local b = K.button(d, 12, first, inner, 27, "", nil, nil, "plain")
    b.icon = K.icon(b, 0, 4, 18)
    b.name = K.elide(K.text(b, 26, 1, 10, 17, "", 12))
    b.track = K.block(b, 26, 20, 10, 3, "text", "BORDER", .07)
    b.bar = K.block(b, 26, 20, 10, 3, "power", "ARTWORK")
    b.share = K.text(b, 232, 0, 48, 27, "", 12, "muted", "RIGHT")
    b.total = K.text(b, 284, 0, 52, 27, "", 12, "text", "RIGHT")
    b.tipSide = "ANCHOR_LEFT"
    fit(b, 27)
    return b
end
-- The same member in the other tables, each figure a way to its page.
local figures = {{"DamageDone", "HealingDone"}, {"Interrupts", "Dispels"}, {"DamageTaken"}, {"AvoidableDamageTaken"}, {"Deaths"}}
local function figure(d, key, x, y, w)
    local b = K.button(d, x, y, w, 24, "", function(self)
        if self.row then K.visit(key, self.row) end
    end, nil, "plain")
    b.key = key
    b.label = K.text(b, 4, 0, w-8, 24, "", 12, "muted")
    b.value = K.flow(b, 4, 0, w-22, 24, 2, 1, "RIGHT")
    b.arrow = K.glyph(b, "next", w-14, 7, 10, "faint")
    b.tipSide = "ANCHOR_LEFT"
    return b
end
local function card(v)
    local d = K.card(v, K.width-side, 0, side, K.desk, "panel", "hair")
    d.who = K.flow(d, 12, 12, inner, 24, 2, 1)
    d.sum = K.flow(d, 12, 12, inner, 24, 6, 0, "RIGHT")
    d.column = K.text(d, 12, 44, 206, 24, "", 12, "muted")
    K.text(d, 220, 44, 72, 24, T("占比","Share"), 12, "muted", "RIGHT")
    K.text(d, 292, 44, 56, 24, T("总量","Total"), 12, "muted", "RIGHT")
    K.line(d, 12, 68, inner, false, "line")
    d.rows = {}
    for i = 1, spellRows do d.rows[i] = part(d) end
    d.thumb = K.thumb(d, side-9, first, 27)
    d.empty = K.text(d, 12, first+4, inner, 24, "", 12, "muted")
    d.answer = K.answer(d, 12, inner)
    d.rest = K.frame("Frame", d, 0, foot-24*#figures-4, side, 24*#figures+4)
    K.line(d.rest, 12, 0, inner)
    d.figures = {}
    for line, keys in ipairs(figures) do
        for i, key in ipairs(keys) do
            local w = #keys > 1 and (inner-16)/2+8 or inner+8
            d.figures[key] = figure(d.rest, key, 8+(i-1)*(w+8), 4+(line-1)*24, w)
        end
    end
    K.wheel(d, function(delta)
        local target = K.clamp(ui.offsetR+delta*2, d.visible or spellRows, d.total or 0)
        if target == ui.offsetR then return end
        ui.offsetR = target
        F.draw()
    end)
    return d
end
function ranking.create(parent)
    local v = K.frame("Frame", parent, 0, 0, K.width, K.desk)
    v.heading = K.text(v, 22, 0, 260, 22, "", 12, "faint")
    v.share = K.text(v, 286, 0, 50, 22, T("占比","Share"), 12, "faint", "RIGHT")
    v.total = K.text(v, 336, 0, 54, 22, T("总量","Total"), 12, "faint", "RIGHT")
    v.per = K.text(v, 390, 0, 46, 22, "", 12, "faint", "RIGHT")
    v.rows = {}
    for i = 1, pool do
        v.rows[i] = K.memberRow(v, 0, top+(i-1)*20, wide, 20, {{290, 46, "secondary"}, {340, 50}, {394, 42}}, choose)
    end
    v.visible = pool
    v.thumb = K.thumb(v, 446, top, pool*20)
    v.empty = K.text(v, 0, 0, wide, 22, "", 12, "muted")
    K.wheel(v, function(delta)
        local target = K.clamp(ui.offset+delta*3, v.visible, #K.rows(F.current, K.metricKey()))
        if target == ui.offset then return end
        ui.offset = target
        F.draw()
    end)
    v.detail = card(v)
    return v
end

-- Without a rate the other columns stand at the right edge and the bars get its room.
local function columns(v, rate)
    local shift = rate and 0 or 46
    v.per:SetText(rate or "")
    if v.shift == shift then return end
    v.shift = shift
    K.put(v.share, v, 286+shift, 0)
    K.put(v.total, v, 336+shift, 0)
    for _, b in ipairs(v.rows) do
        K.put(b.cells[1], b, 290+shift, 0)
        K.put(b.cells[2], b, 340+shift, 0)
        b.edge, b.tall = 290+shift, nil
    end
end
-- A death: when and to what. A certain one comes before one that may be feigned.
local function fallen(s, row)
    local death, count = K.own(s.stats.Deaths, row.person)
    if not death then return nil, {{{count and "0" or "—", "faint"}}} end
    local open, hit = death.unconfirmed, death.lastHit
    local when = {F.time(death.time) .. (open and T(" 待核实"," Unconfirmed") or ""), open and "gold" or "red", gap=8}
    if open or not hit then return death, {{when}} end
    return death, {{{icon=hit.icon}, {hit.name, "secondary", gap=5, cut=true}, when}}
end
local function amount(s, key, row, current)
    local data = s.stats[key]
    local rate = K.rate(key, data)
    -- The same reading as in the table of a small group: 0 is known, a dash is not.
    local found, count = K.own(data, row.person)
    -- Two sources with one identity: neither is this member's figure for certain.
    if (count or 0) > 1 then found, count = nil, nil end
    if current then found, count = row, 1 end
    local value = found and K.value(found, rate) or count == 0 and 0 or nil
    local text = rate and K.pace(value) or (key == "Interrupts" or key == "Dispels") and value and F.whole(value) or fmt(value)
    local parts = {{text, (value or 0) > 0 and "text" or "faint", gap=8}}
    -- What it was that could have been avoided.
    local entry = key == "AvoidableDamageTaken" and found and not found.conflictingSpells and F.details(s, key, found)[1]
    if entry then parts = {{icon=entry.icon}, {entry.name, "secondary", gap=5, cut=true}, parts[1]} end
    return found and (value or 0) > 0 and found or nil, {parts}, rate
end
local function elsewhere(d, s, key, row)
    d.rest:SetShown(not row.enemy)
    if row.enemy then return foot end
    for target, b in pairs(d.figures) do
        local current, found, groups, rate = key == target, nil, nil, nil
        if target == "Deaths" then found, groups = fallen(s, row)
        else found, groups, rate = amount(s, target, row, current) end
        b.row = not current and found or nil
        b:SetEnabled(b.row ~= nil)
        if not b.row then K.leave(b) end
        b.arrow:SetShown(b.row ~= nil)
        local label = rate or F.metric[target].label
        local span = K.measure(label, 12)+2
        b.label:SetText(label)
        b.label:SetWidth(span)
        b.value:Set(groups, b:GetWidth()-30-span)
    end
    return foot-24*#figures-12
end
local function detail(d, s, key, row, total, rate)
    d:SetShown(row ~= nil)
    if not row then return end
    local share = total and total > 0 and string.format("%.1f%%", 100*row.amount/total)
    local sum = {}
    if share then sum[#sum+1] = {{share, "muted"}, drop=1} end
    if rate then sum[#sum+1] = {{fmt(row.amount), "muted"}, drop=2} end
    sum[#sum+1] = rate and {{rate, "faint"}, {K.pace(row.rate), "text", 16, gap=5}} or {{fmt(row.amount), "text", 16}}
    local who = {{unit=row, size=22}, {F.displayName(s, row), nil, 16, class=row, gap=8, cut=true}}
    if row.enemy then who[2].class, who[2][2] = nil, "text" end
    if row.mine and not F.db.hideNames then who[3] = {F.me, "gold", gap=6} end
    -- The name keeps at least half of the line.
    local used = d.sum:Set(sum, math.max(inner/2, inner-K.span({who})-12))
    d.who:Set({who}, inner-used-12)
    local boss = row.enemy and row.name == s.name and F.bossFor(s)
    if boss then d.who.icons[1]:Face(boss) end

    local list, bottom = F.details(s, key, row), elsewhere(d, s, key, row)
    bottom = d.answer:Set(s, key == "AvoidableDamageTaken" and F.advice(s, list[1] and list[1].spell) or nil, false, bottom)
    local kind = row.enemy and row.byUnit and T("来源","Source") or T("技能","Ability")
    if row.partial or row.conflictingSpells then kind = kind .. "  ·  " .. T("部分数据","Partial") end
    d.column:SetText(#list > 0 and kind or "")
    -- What the listed spells leave open gets a line of its own, so the shares add up.
    if row.spellSubtotal then
        local shown = {}
        for i, e in ipairs(list) do shown[i] = e end
        shown[#shown+1] = {name=T("其他","Other"), amount=row.amount-row.spellSubtotal, rest=true}
        list = shown
    end
    local tall = #list <= 5 and #list*36 <= bottom-first and 36 or 27
    local visible = math.min(spellRows, math.floor((bottom-first)/tall))
    d.visible, d.total = visible, #list
    ui.offsetR = K.clamp(ui.offsetR, visible, #list)
    for i, b in ipairs(d.rows) do
        local e = i <= visible and list[ui.offsetR+i] or nil
        b:SetShown(e ~= nil)
        if e then
            K.put(b, d, 12, first+(i-1)*tall)
            fit(b, tall)
            b.icon:SetShown(not e.rest)
            if e.contributor then b.icon:Unit(e) elseif not e.rest then b.icon:File(e.icon) end
            K.say(b.name, F.spellLabel(s, e), e.rest and "muted" or "text")
            local measured = not row.conflictingSpells and row.amount > 0 and e.amount and e.amount > 0 or false
            b.track:SetShown(measured)
            b.bar:SetShown(measured)
            if measured then
                K.fill(b.bar, e.rest and "line" or tones[key] or "power")
                b.bar:SetWidth(math.max(1, b.wide*math.min(1, e.amount/row.amount)))
            end
            b.share:SetText(measured and string.format("%.1f%%", e.amount/row.amount*100) or "")
            b.total:SetText(fmt(e.amount))
            b.tip = F.spellLabel(s, e) .. (e.spell and "  #" .. e.spell or "") .. "\n" .. F.whole(e.amount)
        end
    end
    d.thumb.h = visible*tall
    K.slide(d.thumb, ui.offsetR, visible, #list)
    d.empty:SetText(#list > 0 and "" or (F.locked() and T("脱战后更新","Updates after combat") or T("无明细","No details")))
end
function ranking.render(v, s)
    local key = K.metricKey()
    local meta, data = F.metric[key], s.stats[key]
    local rows, room = data.rows, K.desk-top
    local tall = K.pitch(#rows, room)
    local visible = math.min(pool, math.floor(room/tall))
    v.visible = visible
    K.restore(rows)
    K.reveal(visible, #rows)
    local total, rate = K.total(s, key), K.rate(key, data)
    if key == "EnemyDamageTaken" then
        v.heading:SetText(meta.label .. (total and "  ·  " .. fmt(total) or data.partial and "  ·  " .. T("部分数据","Partial") or ""))
    else v.heading:SetText(T("成员","Member")) end
    columns(v, rate)
    for _, label in ipairs({v.heading, v.share, v.total, v.per}) do label:SetShown(#rows > 0) end
    local most, names = 0, K.nameRoom(s, rows, tall >= 30 and 13 or 12)
    for _, row in ipairs(rows) do most = math.max(most, K.value(row, rate) or 0) end
    local boss = key == "EnemyDamageTaken" and F.bossFor(s)
    for i, b in ipairs(v.rows) do
        local n = ui.offset+i
        local row = i <= visible and rows[n] or nil
        b.row, b.index = row, n
        b:SetShown(row ~= nil)
        if row then
            K.put(b, v, 0, top+(i-1)*tall)
            b:Fit(tall, names)
            K.paintMember(b, s, row, ranked[key] and n, K.value(row, rate), most, n == ui.selected)
            if boss and row.name == s.name then b.icon:Face(boss) end
            b.cells[1]:SetText(total and total > 0 and string.format("%.1f%%", 100*row.amount/total) or "—")
            b.cells[2]:SetText(fmt(row.amount))
            b.cells[3]:SetText(rate and K.pace(row.rate) or "")
            b.tip = F.displayName(s, row) .. "\n" .. meta.label .. "  " .. F.whole(row.amount)
        end
    end
    K.slide(v.thumb, ui.offset, visible, #rows)
    v.empty:SetText(#rows > 0 and "" or key == "EnemyDamageTaken"
        and T("游戏未提供这场的怪物承伤。","No enemy damage data for this fight.") or K.nothing(data))
    detail(v.detail, s, key, rows[ui.selected], total, rate)
end
