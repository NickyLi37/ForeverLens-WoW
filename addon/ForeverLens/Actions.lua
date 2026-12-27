-- Interrupts and dispels share a page. The game reports successes per
-- member and nothing else: not the cast that was stopped, not the ones missed.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
local actions = {}
F.sections.Actions = actions
local wide, pool, abilities = 400, 20, 3

local function half(v, x, key)
    local c = {key=key, x=x, rows={}}
    c.head = K.heading(v, x, 0, wide-8, key)
    -- The alarm: a key cast that got through, or a debuff nobody removed.
    local card = K.frame("Frame", v, x, 28, wide, 60)
    c.card = card
    card.plate = K.plate(card, 0, 0, wide, 60, 4)
    card.plate:Paint("gold", "gold", .1, .28)
    card.icon = K.icon(card, 12, 10, 24)
    card.line = K.flow(card, 46, 8, wide-58, 18, 1, 0)
    card.note = K.flow(card, 46, 8, wide-58, 18, 1, 0, "RIGHT")
    card.advice = K.text(card, 46, 27, wide-58, 32, "", 12, "secondary", "LEFT", true)
    for i = 1, pool do
        local b = K.memberRow(v, x, 0, wide-8, 20, {{356, 30}})
        b.with = K.flow(b, 0, 0, 10, 20, 3*abilities+1, abilities)
        c.rows[i] = b
    end
    c.thumb = K.thumb(v, x+wide-3, 28, 400)
    c.empty = K.text(v, x+20, 28, wide-20, 24, "", 12, "muted")
    return c
end
function actions.create(parent)
    local v = K.frame("Frame", parent, 0, 0, K.width, K.desk)
    v.Interrupts = half(v, 0, "Interrupts")
    v.Dispels = half(v, K.width-wide, "Dispels")
    K.line(v, K.width/2, 0, K.desk, true)
    -- Each half scrolls on its own; the cursor decides which. The rows
    -- listen too, so it works whichever frame the client hands the wheel to.
    for _, c in ipairs({v.Interrupts, v.Dispels}) do
        c.zone = K.frame("Frame", v, c.x, 0, wide, K.desk)
        local function scroll(delta)
            local target = K.clamp((ui.actionOffset[c.key] or 0)+delta*3, c.visible or pool, c.total or 0)
            if target == (ui.actionOffset[c.key] or 0) then return end
            ui.actionOffset[c.key] = target
            F.draw()
        end
        K.wheel(c.zone, scroll)
        for _, b in ipairs(c.rows) do K.wheel(b, scroll) end
    end
    return v
end
-- What a member did it with. One ability needs no number of its own. With several the names give
-- way first, the last one before the others. Abilities that find no room even so are counted.
local function with(list, room)
    local few = math.min(#list, abilities)
    while true do
        local groups, bare = {}, {}
        for i = 1, few do
            local e = list[i]
            local count = #list > 1 and {F.whole(e.amount), "muted", gap=4} or nil
            groups[i] = {{icon=e.icon}, {e.name, "secondary", gap=4, cut=#list == 1, drop=#list > 1 and i or nil}, count}
            bare[i] = {{icon=e.icon}, count}
        end
        if few < #list then
            groups[few+1] = {{"+" .. #list-few, "faint"}}
            bare[few+1] = groups[few+1]
        end
        if few <= 1 or K.span(bare) <= room then return groups end
        few = few-1
    end
end
local function render(v, c, s, alarms)
    local key, data = c.key, s.stats[c.key]
    local rows = data.rows
    -- A list of which nothing can be read is unknown, not zero.
    local some = data.known and (data.total > 0 or not data.partial)
    c.head:Set(F.metric[key].label, {{{some and F.whole(data.total) or "—", some and data.partial and "gold" or "text", 14}}})
    local alarm
    for _, item in ipairs(alarms) do
        if item.key == key then alarm = item; break end
    end
    local card, top = c.card, 28
    card:SetShown(alarm ~= nil)
    if alarm then
        card.icon:File(alarm.icon)
        local used = card.note:Set({{{alarm.note, "secondary"}}})
        card.line:Set({{{alarm.name, "gold", 13, cut=true}}}, wide-70-used)
        local lines = K.fit(card.advice, K.clauses(alarm.advice, wide-58, 12), wide-58, 12)
        card.advice:SetHeight(lines)
        card:SetHeight(lines+36)
        card.plate:Place(0, 0, wide, lines+36)
        top = 28+lines+36+8
    end
    local tall = K.pitch(#rows, K.desk-top)
    local visible = math.min(pool, math.floor((K.desk-top)/tall))
    local focus = ui.focus and ui.focus.person
    if focus and ui.revealing then
        for i, row in ipairs(rows) do if row.person == focus then ui.actionOffset[key] = i-1 end end
    end
    local offset = K.clamp(ui.actionOffset[key], visible, #rows)
    ui.actionOffset[key], c.visible, c.total = offset, visible, #rows
    -- The names keep a third of the row, what they did it with stands in one line behind them.
    local big = tall >= 30
    local left, names = big and 54 or 44, math.min(130, K.nameRoom(s, rows, big and 13 or 12))
    local best = rows[1] and rows[1].amount or 0
    for i, b in ipairs(c.rows) do
        local row = i <= visible and rows[offset+i] or nil
        b.row = row
        b:SetShown(row ~= nil)
        if row then
            local list, name = F.details(s, key, row), F.displayName(s, row)
            K.put(b, v, c.x, top+(i-1)*tall)
            b.most = names
            b:Count(best, big and 13 or 12)
            b:Fit(tall, b.edge-66-left)
            K.paintMember(b, s, row, nil, row.amount, best, focus ~= nil and row.person == focus)
            b.with.x, b.with.h = left+names+12, tall
            local room = b.edge-72-b.with.x
            b.with:Set(with(list, room), room)
            b.cells[1]:SetText(F.whole(row.amount))
            local lines = {name}
            for _, e in ipairs(list) do lines[#lines+1] = F.spellLabel(s, e) .. "  " .. F.whole(e.amount) end
            if #list == 0 then lines[2] = F.locked() and T("脱战后更新","Updates after combat") or T("无明细","No details") end
            b.tip = table.concat(lines, "\n")
        end
    end
    c.thumb.y, c.thumb.h = top, visible*tall
    K.slide(c.thumb, offset, visible, #rows)
    K.put(c.empty, v, c.x+20, top)
    c.empty:SetText(#rows > 0 and "" or K.nothing(data, true))
end
function actions.render(v, s)
    local alarms = F.alarms(s)
    render(v, v.Interrupts, s, alarms)
    render(v, v.Dispels, s, alarms)
    ui.revealing = nil
end
