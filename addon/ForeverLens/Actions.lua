-- Interrupts and dispels share a page. The game reports successes per
-- member and nothing else: not the cast that was stopped, not the ones missed.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
local actions = {}
F.sections.Actions = actions
local pool = 17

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
    c.title = K.text(v, x, 0, 392, 20, "", 12, "secondary")
    K.line(v, x, 19, 392)
    local card = K.panel(v, x, 28, 392, 126, "panel", "line")
    c.card = card
    card.icon = K.icon(card, 10, 10, 24)
    card.label = K.text(card, 42, 7, 340, 15, key == "Interrupts" and T("需要复核的读条","Cast to check")
        or T("需要复核的减益","Debuff to check"), 12, "faint")
    card.name = K.elide(K.text(card, 42, 23, 200, 17, "", 13, "gold"))
    card.ids = K.elide(K.text(card, 42, 23, 140, 17, "", 12, "faint"))
    card.number = K.text(card, 10, 46, 40, 24, "", 18)
    card.unit = K.text(card, 50, 48, 332, 22, "", 12, "secondary")
    card.advice = K.text(card, 10, 72, 372, 32, "", 12, "secondary", "LEFT", true)
    card.sign = K.text(card, 10, 105, 372, 17, "", 12, "gold", "LEFT", true)
    for i = 1, pool do
        local b = K.memberRow(v, x, 0, 388, 20, {{312, 52}}, toggle)
        b.fold = K.glyph(b, "next", 372, 5, 10, "faint")
        c.rows[i] = b
    end
    c.thumb = K.thumb(v, x+389, 28, 340)
    c.empty = K.text(v, x+12, 60, 368, 50, "", 12, "muted", "CENTER", true)
    return c
end
function actions.create(parent)
    local v = K.frame("Frame", parent, 0, 0, 796, 373)
    v.Interrupts = column(v, 0, "Interrupts")
    v.Dispels = column(v, 404, "Dispels")
    -- Each half scrolls on its own; the cursor decides which. The rows
    -- listen too, so it works whichever frame the client hands the wheel to.
    for _, c in ipairs({v.Interrupts, v.Dispels}) do
        c.zone = K.frame("Frame", v, c.x, 0, 392, 373)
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
-- A key cast that damaged you was let through at least once. No damage
-- proves nothing: you may have been dead, out of range or shielded.
local function slipped(s, entry)
    if not entry.spells then return false end
    for _, row in ipairs(s.stats.DamageTaken.rows) do
        if row.mine then
            for _, e in ipairs(F.details(s, "DamageTaken", row)) do
                for _, id in ipairs(entry.spells) do
                    if e.spell == id then return true end
                end
            end
        end
    end
    return false
end
local function render(v, c, s)
    local key, meta, data = c.key, F.metric[c.key], s.stats[c.key]
    local rows = data.rows
    if not data.known then
        c.title:SetText(meta.label .. "  ·  " .. T("客户端未提供此项统计","Metric unavailable"))
    elseif data.partial then
        c.title:SetText(meta.label .. T("  部分数据","  Partial"))
    else
        c.title:SetText(meta.label .. "  ·  " .. string.format(T("成功 %d 次","%d successful"), data.total)
            .. "  ·  " .. string.format(T("%d 人出手","Players: %d"), #rows))
    end
    local entry
    for _, item in ipairs(s.review.rows) do
        if item.row.check and item.key == key then entry = item; break end
    end
    local card = c.card
    card:SetShown(entry ~= nil)
    if entry then
        card.icon:File(entry.row.icon)
        local span = math.min(K.measure(entry.name, 13)+4, 230)
        K.put(card.name, card, 42, 23, span, 17)
        card.name:SetText(entry.name)
        K.put(card.ids, card, 48+span, 23, 330-span, 17)
        card.ids:SetText(entry.ids)
        local number = entry.count and F.whole(entry.count) or "—"
        span = K.measure(number, 18)+6
        K.put(card.number, card, 10, 46, span, 24)
        card.number:SetText(number)
        K.put(card.unit, card, 12+span, 48, 370-span, 22)
        card.unit:SetText(not entry.count and F.copy.missingStat
            or key == "Interrupts" and T("次成功打断，全场所有目标合计","successful interrupts, all targets")
            or T("次成功驱散，全场所有目标合计","successful dispels, all targets"))
        -- The advice and the line under it wrap; the card is as tall as they need.
        local y = 72
        local tall = K.fit(card.advice, entry.advice or "", 372, 12)
        K.put(card.advice, card, 10, y, 372, tall)
        y = y+tall+4
        local sign = F.copy.dispelNote
        if key == "Interrupts" then
            sign = slipped(s, entry) and T("它对你造成过伤害，至少放出来过一次。","It damaged you, so it got through at least once.") or ""
        end
        K.ink(card.sign, key == "Interrupts" and "gold" or "faint")
        if sign ~= "" then
            tall = K.fit(card.sign, sign, 372, 12)
            K.put(card.sign, card, 10, y, 372, tall)
            y = y+tall+4
        else card.sign:SetText("") end
        K.resize(card, 392, y+4)
        c.top = 40+y
    end
    local top = entry and c.top or 28
    local visible = math.floor((373-top)/20)
    local lines = {}
    for n, row in ipairs(rows) do
        lines[#lines+1] = {row=row, rank=n}
        if ui.unfolded[mark(key, row)] then
            for _, e in ipairs(F.details(s, key, row)) do lines[#lines+1] = {row=row, spell=e} end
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
            K.put(b, v, c.x, top+(i-1)*20)
            b.row, b.spell = row, e
            b.fold:SetShown(not e)
            if e then
                b.rank:SetText("")
                b.icon:Move(40, 2)
                b.icon:File(e.icon)
                K.put(b.name, b, 62, 0, 240, 20)
                K.say(b.name, e.name, "muted")
                b.me:SetShown(false)
                b.bar:SetShown(false)
                b.chosen:SetShown(true)
                b.cells[1]:SetText(F.whole(e.amount))
                b.tip = e.name .. (e.spell and "  #" .. e.spell or "")
            else
                b.icon:Move(22, 2)
                K.ink(b.name, "text")
                K.paintMember(b, s, row, line.rank, row.amount, best, false)
                b.cells[1]:SetText(F.whole(row.amount))
                local open = ui.unfolded[mark(key, row)] and true or false
                if b.open ~= open then
                    b.open = open
                    K.reglyph(b.fold, open and "caret" or "next")
                end
                b.tip = F.displayName(s, row) .. "\n" .. meta.label .. "  " .. row.amount
                    .. T("\n点击展开这名成员用过的技能。","\nClick to list the spells this member used.")
            end
        end
    end
    K.put(c.thumb.track, v, c.x+389, top, 3, visible*20)
    c.thumb.y, c.thumb.h = top, visible*20
    K.slide(c.thumb, offset, visible, #lines)
    K.put(c.empty, v, c.x+12, top+24)
    c.empty:SetText(#rows > 0 and "" or ((not data.known or data.partial)
        and T("客户端未提供完整的此项统计。","The game has not provided this metric.")
        or entry and entry.count == 0 and T("未见成功记录，请对照实际读条。","No successes recorded. Check the actual casts.")
        or T("本场没有此类记录。","No entries for this metric.")))
end
function actions.render(v, s, locked)
    render(v, v.Interrupts, s)
    render(v, v.Dispels, s)
    K.status(locked and K.source(s, true) or T("只含成功次数。游戏不说明被打断或驱散的是哪个技能。",
        "Successes only. The game does not say which cast or debuff was stopped."), F.copy.actionsHint)
end
