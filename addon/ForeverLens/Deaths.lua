-- Deaths: when they happened, who fell, and the last seconds of the selected
-- member from the game's own death recap. Unconfirmed records stay labelled.
local _, F = ...
if not F.active then return end
local T, K, ui, fmt = F.T, F.kit, F.ui, F.fmt
local deaths = {}
F.sections.Deaths = deaths
local visible, eventRows, marks = 12, 5, 40

local function choose(b)
    if not b.row then return end
    ui.selected, ui.offsetR = b.index, 0
    K.remember(b.row)
    F.draw()
end
function deaths.create(parent)
    local v = K.frame("Frame", parent, 0, 0, 796, 373)
    local line = K.panel(v, 0, 0, 796, 62, "panel", "line")
    v.line = line
    line.title = K.text(line, 12, 5, 420, 18, "", 12, "secondary")
    line.cluster = K.text(line, 440, 5, 344, 18, "", 12, "red", "RIGHT")
    line.band = K.block(line, 12, 28, 10, 20, "red", "BORDER", .18)
    K.block(line, 12, 37, 772, 2, "line", "ARTWORK")
    line.from = K.text(line, 12, 44, 80, 15, "00:00", 12, "faint")
    line.to = K.text(line, 704, 44, 80, 15, "", 12, "faint", "RIGHT")
    line.marks = {}
    for i = 1, marks do line.marks[i] = K.block(line, 12, 30, 3, 16, "red", "OVERLAY") end
    K.text(v, 0, 72, 60, 20, T("时间","Time"), 12, "faint")
    K.text(v, 64, 72, 120, 20, T("成员","Member"), 12, "faint")
    local over = T("过量","Overkill")
    local span = K.measure(over, 12)+2
    K.text(v, 190, 72, 178-span, 20, T("最后一击","Last hit"), 12, "faint")
    K.text(v, 374-span, 72, span, 20, over, 12, "faint", "RIGHT")
    K.line(v, 0, 91, 380)
    v.rows = {}
    for i = 1, visible do
        local b = K.button(v, 0, 92+(i-1)*22, 376, 22, "", choose, nil, "plain")
        b.chosen = K.block(b, 0, 0, 376, 22, "surface")
        b.time = K.text(b, 2, 0, 38, 22, "", 12, "red")
        b.icon = K.icon(b, 42, 3, 16)
        b.name = K.elide(K.text(b, 64, 0, 122, 22, "", 12))
        b.cause = K.elide(K.text(b, 190, 0, 136, 22, "", 12, "muted"))
        b.over = K.text(b, 328, 0, 46, 22, "", 12, "muted", "RIGHT")
        v.rows[i] = b
    end
    v.thumb = K.thumb(v, 377, 92, visible*22)
    v.empty = K.text(v, 20, 130, 340, 60, "", 13, "muted", "CENTER", true)
    K.wheel(v, function(delta)
        local target = K.clamp(ui.offset+delta*3, visible, #K.rows(F.current, "Deaths"))
        if target == ui.offset then return end
        ui.offset = target
        F.draw()
    end)
    local d = K.panel(v, 392, 72, 404, 301, "panel", "line")
    v.detail = d
    d.icon = K.icon(d, 10, 10, 24)
    d.name = K.elide(K.text(d, 42, 7, 350, 17, "", 13))
    d.sub = K.elide(K.text(d, 42, 24, 350, 15, "", 12, "muted"))
    K.text(d, 10, 46, 78, 20, T("倒地前","Before"), 12, "faint")
    K.text(d, 92, 46, 148, 20, T("事件","Event"), 12, "faint")
    K.text(d, 244, 46, 70, 20, T("数值","Amount"), 12, "faint", "RIGHT")
    K.text(d, 316, 46, 76, 20, T("受击前生命","HP before"), 12, "faint", "RIGHT")
    K.line(d, 1, 66, 402)
    d.rows = {}
    for i = 1, eventRows do
        local b = K.button(d, 4, 68+(i-1)*24, 392, 24, "", nil, nil, "plain")
        b.fatal = K.block(b, 0, 0, 392, 24, "red", "BACKGROUND", .14)
        b.when = K.text(b, 6, 0, 56, 24, "", 12, "muted")
        b.icon = K.icon(b, 66, 4, 16)
        b.name = K.elide(K.text(b, 88, 0, 150, 24, "", 12))
        b.amount = K.text(b, 240, 0, 70, 24, "", 12, "text", "RIGHT")
        b.hp = K.text(b, 312, 0, 76, 24, "", 12, "muted", "RIGHT")
        b.tipSide = "ANCHOR_LEFT"
        d.rows[i] = b
    end
    d.thumb = K.thumb(d, 398, 68, eventRows*24)
    d.note = K.text(d, 10, 192, 384, 30, "", 12, "faint", "LEFT", true)
    d.heading = K.text(d, 10, 228, 384, 17, T("如何提升","How to improve"), 12, "secondary")
    d.advice = K.text(d, 10, 247, 384, 49, "", 12, "text", "LEFT", true)
    K.wheel(d, function(delta)
        local target = K.clamp(ui.offsetR+delta*2, eventRows, d.total or 0)
        if target == ui.offsetR then return end
        ui.offsetR = target
        F.draw()
    end)
    return v
end
local function detail(d, s, row)
    d:SetShown(row ~= nil)
    if not row then return end
    d.icon:Unit(row)
    d.name:SetText(F.displayName(s, row))
    local long, short = F.impact(s, "Deaths", row)
    K.say(d.sub, F.time(row.time) .. (row.unconfirmed and T(" 待核实"," Unconfirmed") or T(" 阵亡"," death"))
        .. (short and ("  ·  " .. short) or ""), row.unconfirmed and "gold" or "muted")
    -- The recap can reach back a long way. The last five seconds answer
    -- most questions; undated records are shown whole.
    local all, list = row.entries or {}, {}
    for _, e in ipairs(all) do
        if not e.delta or e.delta <= 5 then list[#list+1] = e end
    end
    d.total = #list
    ui.offsetR = K.clamp(ui.offsetR, eventRows, #list)
    for i, b in ipairs(d.rows) do
        local e = list[ui.offsetR+i]
        b:SetShown(e ~= nil)
        if e then
            b.fatal:SetShown(e.fatal or false)
            b.when:SetText(e.delta and (e.delta < .05 and "0.0s" or string.format("-%.1fs", e.delta)) or "—")
            b.icon:File(e.icon)
            -- "Melee" alone does not say who hit.
            local by = F.dealer(s, row, e)
            b.name:SetText(e.melee and by and (e.name .. " · " .. by) or e.name)
            local sign = e.amount and (e.heal and "+" or (e.hit and "-" or "")) or ""
            K.say(b.amount, sign .. fmt(e.amount), e.heal and "green" or (e.hit and "red" or "muted"))
            local share = e.share and string.format("%d%%", math.floor(e.share*100+.5))
            b.hp:SetText(e.hp and (fmt(e.hp) .. (share and "  " .. share or "")) or "")
            b.tip = e.name .. (e.spell and "  #" .. e.spell or "")
            if by then b.tip = b.tip .. T("\n来自 ","\nFrom ") .. by end
            if e.amount then b.tip = b.tip .. "\n" .. sign .. e.amount end
            if e.hp then b.tip = b.tip .. T("\n受击前生命 ","\nHP before ") .. e.hp .. (share and "  " .. share or "") end
            if e.over and e.over > 0 then b.tip = b.tip .. T("\n过杀 ","\nOverkill ") .. e.over end
        end
    end
    K.slide(d.thumb, ui.offsetR, eventRows, #list)
    local note
    if #all == 0 then
        note = F.locked() and T("脱战后可读取明细。","Details available after combat.") or (F.copy.noDetails:gsub("\n", " "))
    elseif #list < #all then
        note = string.format(T("只列出倒地前 5 秒，另有 %d 条更早的记录。","Last 5 seconds only. Earlier records hidden: %d."), #all-#list)
    else note = long or T("从阵亡时刻向前回看。悬停查看生命与过杀明细。","Latest hit first. Hover for exact HP and overkill.") end
    -- One line or two for the note; the advice takes what is left under it.
    -- A note that needs a third line gives way to its short form above.
    local tall = K.fit(d.note, note, 384, 12)
    if tall > 30 and note == long then
        note = T("从阵亡时刻向前回看。悬停查看生命与过杀明细。","Latest hit first. Hover for exact HP and overkill.")
        tall = K.fit(d.note, note, 384, 12)
    end
    tall = math.min(tall, 30)
    K.put(d.note, d, 10, 192, 384, tall)
    local y = 198+tall
    K.put(d.heading, d, 10, y)
    local advice
    if row.unconfirmed then
        advice = row.class == "HUNTER" and F.copy.hunter
            or T("缺少死亡回顾编号，本条未计入集中减员。","Missing recap ID. Excluded from death clusters.")
    else
        local entry
        for _, item in ipairs(s.review.rows) do
            if item.row == row then entry = item; break end
        end
        advice = F.tip(s, entry)
    end
    K.put(d.advice, d, 10, y+19, 384, math.min(K.fit(d.advice, advice or "", 384, 12), 277-y))
end
function deaths.render(v, s, locked)
    local data, r = s.stats.Deaths, s.review
    local rows = data.rows
    K.restore(rows)
    K.reveal(visible, #rows)
    local line, span = v.line, s.duration and s.duration > 0 and s.duration
    line.title:SetText(not data.known and (F.metric.Deaths.label .. "  ·  " .. T("客户端未提供此项统计","Metric unavailable"))
        or (T("已确认阵亡","Confirmed deaths") .. "  " .. data.total .. (data.pending and ("  ·  " .. data.pending .. T(" 待核"," pending")) or "")
        .. (span and ("    00:00 – " .. F.time(span)) or "")))
    line.cluster:SetText(#r.group > 0 and (F.time(r.group[1].time) .. "   " .. #r.group .. T(" 人在 8 秒内阵亡"," deaths in 8s")) or "")
    line.to:SetText(span and F.time(span) or "")
    local function at(t) return 12+772*math.max(0, math.min(1, t/span)) end
    local banded = span and #r.group > 0 or false
    line.band:SetShown(banded)
    if banded then
        local from = at(r.group[1].time)
        K.put(line.band, line, from-3, 28, math.max(8, at(r.group[#r.group].time)-from+6), 20)
    end
    for i, mark in ipairs(line.marks) do
        local row = rows[i]
        local shown = span and row and row.time and row.time >= 0 and row.time <= span or false
        mark:SetShown(shown)
        if shown then
            local chosen = i == ui.selected
            K.put(mark, line, at(row.time)-1, chosen and 27 or 30, 3, chosen and 22 or 16)
            K.fill(mark, chosen and "text" or (row.unconfirmed and "gold" or "red"))
        end
    end
    for i, b in ipairs(v.rows) do
        local n = ui.offset+i
        local row = rows[n]
        b.row, b.index = row, n
        b:SetShown(row ~= nil)
        if row then
            b.chosen:SetShown(n == ui.selected)
            K.say(b.time, F.time(row.time), row.unconfirmed and "gold" or "red")
            b.icon:Unit(row)
            local name = F.displayName(s, row)
            b.name:SetText(name)
            K.say(b.cause, row.unconfirmed and T("待核实","Unconfirmed") or (row.lastHit and row.lastHit.name or T("阵亡","Death")),
                row.unconfirmed and "gold" or "muted")
            local over = row.lastHit and row.lastHit.over
            b.over:SetText(over and over > 0 and fmt(over) or "")
            local by = F.dealer(s, row, row.lastHit)
            b.tip = name .. "\n" .. F.time(row.time) .. (row.lastHit and ("\n" .. row.lastHit.name
                .. (by and " · " .. by or "")) or "")
            local impact = F.impact(s, "Deaths", row)
            if impact then b.tip = b.tip .. "\n" .. impact end
            if row.unconfirmed then b.tip = b.tip .. T("\n待核实，不参与集中减员分析。","\nUnconfirmed. Excluded from death clusters.") end
        end
    end
    K.slide(v.thumb, ui.offset, visible, #rows)
    v.empty:SetText(#rows > 0 and "" or (data.known and not data.partial and T("本场没有此类记录。","No entries for this metric.")
        or T("阵亡记录不完整，建议核对完整的战斗日志。","Death data incomplete. Check the full combat log.")))
    detail(v.detail, s, rows[ui.selected])
    local left
    if locked then left = K.source(s, true)
    elseif data.known and data.partial then
        left = T("已确认 ","Confirmed ") .. data.total .. T("  ·  待核 ","  ·  Unconfirmed ") .. (data.pending or 0)
            .. T("  ·  阵亡记录不完整","  ·  Incomplete death records")
    else left = K.source(s) end
    K.status(left, F.copy.deathsHint)
end
