-- Interrupts and dispels share a page. The game reports successes per
-- member and nothing else: not the cast that was stopped, not the ones missed.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
local actions = {}
F.sections.Actions = actions
local wide, pool = 390, 19

-- A refresh replaces every row table, so an open member is remembered by who it is.
local function mark(key, row)
    return row.person and (key .. "\n" .. tostring(row.person)) or row
end
local function column(v, x, key)
    local c = {key=key, rows={}, x=x}
    local function toggle(b)
        local row = b.row
        if not row or b.spell then return end
        local id = mark(key, row)
        ui.unfolded[id] = not ui.unfolded[id] or nil
        F.draw()
    end
    K.glyph(v, K.metricGlyph[key], x, 3, 13, K.metricTone[key])
    c.title = K.text(v, x+18, 0, 240, 18, F.metric[key].label, 13)
    c.count = K.text(v, x+260, 0, wide-260, 18, "", 13, "text", "RIGHT")
    K.line(v, x, 19, wide)
    -- The alarm: a key cast that got through, or a debuff nobody removed.
    local card = K.panel(v, x, 28, wide, 60, "panel")
    c.card = card
    card.side = K.block(card, 0, 0, 3, 60, "gold", "ARTWORK")
    card.icon = K.icon(card, 12, 10, 24)
    card.name = K.elide(K.text(card, 46, 7, 200, 17, "", 13, "gold"))
    card.note = K.text(card, 250, 7, wide-262, 17, "", 12, "secondary", "RIGHT")
    card.advice = K.text(card, 46, 26, wide-58, 32, "", 12, "secondary", "LEFT", true)
    for i = 1, pool do
        local b = K.memberRow(v, x, 0, wide-4, 20, {{310, 52}}, toggle)
        b.fold = K.glyph(b, "next", wide-20, 5, 10, "faint")
        c.rows[i] = b
    end
    c.thumb = K.thumb(v, x+wide-3, 28, 340)
    c.empty = K.text(v, x, 28, wide, 24, "", 12, "muted")
    return c
end
function actions.create(parent)
    local v = K.frame("Frame", parent, 0, 0, 796, K.bodyTall)
    v.Interrupts = column(v, 0, "Interrupts")
    v.Dispels = column(v, 406, "Dispels")
    -- Each half scrolls on its own; the cursor decides which. The rows
    -- listen too, so it works whichever frame the client hands the wheel to.
    for _, c in ipairs({v.Interrupts, v.Dispels}) do
        c.zone = K.frame("Frame", v, c.x, 0, wide, K.bodyTall)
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
local function render(v, c, s, alarms)
    local key, meta, data = c.key, F.metric[c.key], s.stats[c.key]
    local rows = data.rows
    -- A list of which nothing can be read is unknown, not zero.
    local some = data.known and (data.total > 0 or not data.partial)
    K.say(c.count, some and F.whole(data.total) or "—", some and data.partial and "gold" or "text")
    local alarm
    for _, item in ipairs(alarms) do
        if item.key == key then alarm = item; break end
    end
    local card, top = c.card, 28
    card:SetShown(alarm ~= nil)
    if alarm then
        card.icon:File(alarm.icon)
        local span = K.measure(alarm.note, 12)+2
        K.put(card.note, card, wide-12-span, 7, span, 17)
        card.note:SetText(alarm.note)
        K.put(card.name, card, 46, 7, wide-64-span, 17)
        card.name:SetText(alarm.name)
        local tall = K.fit(card.advice, alarm.advice, wide-58, 12)
        card.advice:SetHeight(tall)
        tall = math.max(44, 34+tall)
        K.resize(card, wide, tall)
        card.side:SetHeight(tall)
        top = 28+tall+8
    end
    -- With room to spare every member's spells are listed without a click.
    -- Each member is a call to the client, so stop as soon as they cannot all fit.
    local room, whole = K.bodyTall-top, #rows
    for _, row in ipairs(rows) do
        if whole*20 > room then break end
        whole = whole+#F.details(s, key, row)
    end
    local tall = whole*30 <= room and 30 or 20
    local visible = math.floor(room/tall)
    local roomy = whole <= visible
    local lines = {}
    for n, row in ipairs(rows) do
        lines[#lines+1] = {row=row, rank=n}
        if roomy or ui.unfolded[mark(key, row)] then
            local list = F.details(s, key, row)
            for _, e in ipairs(list) do lines[#lines+1] = {row=row, spell=e} end
            -- A click that finds nothing to list says so, in the words of the ranking.
            if #list == 0 and not roomy then
                lines[#lines+1] = {row=row, spell={name=F.locked() and T("脱战后更新","Updates after combat") or T("无明细","No details")}}
            end
        end
    end
    local best = rows[1] and rows[1].amount or 0
    local offset = K.clamp(ui.actionOffset[key], visible, #lines)
    ui.actionOffset[key], c.visible, c.total = offset, visible, #lines
    for i, b in ipairs(c.rows) do
        local line = i <= visible and lines[offset+i] or nil
        b:SetShown(line ~= nil)
        if line then
            local row, e = line.row, line.spell
            K.put(b, v, c.x, top+(i-1)*tall)
            b:Fit(tall)
            b.row, b.spell = row, e
            b.fold:SetShown(not e and not roomy)
            if e then
                local size = tall > 20 and 20 or 16
                b.rank:SetText("")
                b.icon:Resize(size, b.left+6, (tall-size)/2)
                b.icon:Move(b.left+6, (tall-size)/2)
                b.icon:File(e.icon)
                b.icon:SetShown(e.amount ~= nil)
                K.put(b.name, b, b.left+12+size, 0, 300-b.left-12-size, tall)
                K.say(b.name, F.spellLabel(s, e), "muted")
                b.me:SetShown(false)
                b.bar:SetShown(false)
                b.cap:SetShown(false)
                b.mark:SetShown(false)
                b.track:SetShown(false)
                b.chosen:SetShown(false)
                b.cells[1]:SetText(e.amount and F.whole(e.amount) or "")
                K.ink(b.cells[1], "muted")
                b.tip = e.amount and F.spellLabel(s, e) .. (e.spell and "  #" .. e.spell or "") or nil
            else
                local size = tall > 20 and 24 or 16
                b.icon:Resize(size, tall > 20 and 23 or 22, (tall-size)/2)
                b.icon:Move(tall > 20 and 23 or 22, (tall-size)/2)
                b.icon:Show()
                b.track:SetShown(true)
                K.ink(b.name, "text")
                K.paintMember(b, s, row, line.rank, row.amount, best, false)
                b.cells[1]:SetText(F.whole(row.amount))
                K.ink(b.cells[1], "text")
                local open = ui.unfolded[mark(key, row)] and true or false
                if b.open ~= open then
                    b.open = open
                    K.reglyph(b.fold, open and "caret" or "next")
                end
                -- The row says it all, unless a long name is cut.
                local name = F.displayName(s, row)
                b.tip = K.measure(name, b.size) > b.name:GetWidth() and name or nil
            end
        end
    end
    K.put(c.thumb.track, v, c.x+wide-3, top, 3, visible*tall)
    c.thumb.y, c.thumb.h = top, visible*tall
    K.slide(c.thumb, offset, visible, #lines)
    K.put(c.empty, v, c.x, top)
    c.empty:SetText(#rows > 0 and "" or K.nothing(data, true))
end
function actions.render(v, s, locked)
    local alarms = F.alarms(s)
    render(v, v.Interrupts, s, alarms)
    render(v, v.Dispels, s, alarms)
end
