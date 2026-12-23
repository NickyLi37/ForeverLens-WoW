-- Deaths: when they happened, who fell, and the last hits on the selected
-- member from the game's own death recap. Unconfirmed records stay labelled.
local _, F = ...
if not F.active then return end
local T, K, ui, fmt = F.T, F.kit, F.ui, F.fmt
local deaths = {}
F.sections.Deaths = deaths
local visible, eventRows, marks, causes = 8, 7, 40, 3
local top = 58

local function choose(b)
    if not b.row then return end
    ui.selected, ui.offsetR = b.index, 0
    K.remember(b.row)
    F.draw()
end
-- One strip of the member's full health: what was left, what this hit took,
-- and under it what healing had put back since the hit before.
local function health(parent, x, y, w, h)
    local g = {parent=parent, x=x, y=y, w=w, h=h}
    g.base = K.block(parent, x, y, w, h, "surface", "BORDER")
    g.left = K.block(parent, x, y, 1, h, "muted", "ARTWORK")
    g.lost = K.block(parent, x, y, 1, h, "red", "ARTWORK")
    g.back = K.block(parent, x, y+h+1, 1, 2, "green", "ARTWORK")
    return g
end
local function paintHealth(g, full, before, after, prior)
    local on = full and full > 0 and before and true or false
    g.base:SetShown(on)
    g.left:SetShown(on and after > 0)
    g.lost:SetShown(on and before > after)
    local healed = on and prior and before > prior or false
    g.back:SetShown(healed)
    if not on then return end
    local function at(n) return g.w*math.max(0, math.min(1, n/full)) end
    K.put(g.left, g.parent, g.x, g.y, math.max(1, at(after)), g.h)
    K.fill(g.left, "muted", .5)
    K.put(g.lost, g.parent, g.x+at(after), g.y, math.max(1, at(before)-at(after)), g.h)
    if healed then K.put(g.back, g.parent, g.x+at(prior), g.y+g.h+1, math.max(1, at(before)-at(prior)), 2) end
end
function deaths.create(parent)
    local v = K.frame("Frame", parent, 0, 0, 796, K.bodyTall)
    local line = K.panel(v, 0, 0, 796, 48, "panel")
    v.line = line
    line.title = K.text(line, 12, 3, 420, 18, "", 13)
    line.cluster = K.text(line, 440, 3, 344, 18, "", 13, "red", "RIGHT")
    line.band = K.block(line, 12, 24, 10, 18, "red", "BORDER", .18)
    K.block(line, 52, 32, 692, 2, "line", "ARTWORK")
    line.from = K.text(line, 12, 24, 40, 18, "00:00", 12, "faint")
    line.to = K.text(line, 744, 24, 40, 18, "", 12, "faint", "RIGHT")
    line.marks = {}
    for i = 1, marks do line.marks[i] = K.block(line, 12, 26, 3, 14, "red", "OVERLAY") end
    K.text(v, 8, top, 50, 18, T("时间","Time"), 12, "faint")
    K.text(v, 68, top, 108, 18, T("成员","Member"), 12, "faint")
    K.text(v, 180, top, 104, 18, T("最后一击","Last hit"), 12, "faint")
    K.text(v, 286, top, 90, 18, T("受击前生命","HP before"), 12, "faint", "RIGHT")
    K.line(v, 0, top+19, 380)
    v.rows = {}
    for i = 1, visible do
        local b = K.button(v, 0, top+21+(i-1)*26, 376, 26, "", choose, nil, "plain")
        b.chosen = K.block(b, 0, 0, 376, 26, "pick")
        b.cap = K.block(b, 0, 0, 2, 26, "accent", "ARTWORK")
        b.time = K.text(b, 8, 0, 36, 26, "", 12, "red")
        b.icon = K.icon(b, 45, 4, 18)
        b.name = K.elide(K.text(b, 69, 0, 106, 26, "", 13))
        b.cause = K.elide(K.text(b, 180, 0, 102, 26, "", 12, "secondary"))
        b.share = K.text(b, 284, 0, 36, 26, "", 12, "text", "RIGHT")
        b.gauge = health(b, 326, 9, 46, 7)
        v.rows[i] = b
    end
    v.thumb = K.thumb(v, 377, top+21, visible*26)
    v.empty = K.text(v, 8, top+26, 360, 24, "", 12, "muted")
    -- What did the killing, most deaths first.
    v.why = K.text(v, 8, 276, 370, 18, T("死因","Killed by"), 13)
    v.rule = K.line(v, 0, 295, 380)
    v.causes = {}
    for i = 1, causes do
        local b = K.button(v, 0, 297+(i-1)*25, 380, 25, "", nil, nil, "plain")
        b.icon = K.icon(b, 8, 3, 18)
        b.name = K.elide(K.text(b, 34, 0, 146, 25, "", 13))
        b.who = K.elide(K.text(b, 184, 0, 146, 25, "", 12, "muted", "RIGHT"))
        b.count = K.text(b, 336, 0, 36, 25, "", 13, "red", "RIGHT")
        v.causes[i] = b
    end
    K.wheel(v, function(delta)
        local target = K.clamp(ui.offset+delta*3, visible, #K.rows(F.current, "Deaths"))
        if target == ui.offset then return end
        ui.offset = target
        F.draw()
    end)
    local d = K.panel(v, 392, top, 404, K.bodyTall-top, "panel")
    v.detail = d
    d.icon = K.icon(d, 12, 9, 30)
    d.name = K.elide(K.text(d, 50, 6, 344, 19, "", 15))
    d.sub = K.elide(K.text(d, 50, 25, 344, 16, "", 12, "secondary"))
    K.text(d, 12, 46, 65, 18, T("倒地前","Before"), 12, "faint")
    K.text(d, 78, 46, 92, 18, T("承受","Event"), 12, "faint")
    K.text(d, 176, 46, 58, 18, T("数值","Amount"), 12, "faint", "RIGHT")
    K.text(d, 240, 46, 152, 18, T("受击前生命","HP before"), 12, "faint", "RIGHT")
    K.line(d, 0, 65, 404)
    d.rows = {}
    for i = 1, eventRows do
        local b = K.button(d, 4, 67+(i-1)*26, 392, 26, "", nil, nil, "plain")
        b.fatal = K.block(b, 0, 0, 392, 26, "red", "BACKGROUND", .12)
        b.when = K.text(b, 8, 0, 42, 26, "", 12, "muted")
        b.icon = K.icon(b, 51, 4, 18)
        b.name = K.elide(K.text(b, 75, 0, 98, 26, "", 12))
        b.amount = K.text(b, 174, 0, 56, 26, "", 12, "text", "RIGHT")
        b.hp = K.text(b, 234, 0, 40, 26, "", 12, "muted", "RIGHT")
        b.gauge = health(b, 280, 8, 108, 8)
        b.tipSide = "ANCHOR_LEFT"
        d.rows[i] = b
    end
    d.thumb = K.thumb(d, 398, 67, eventRows*26)
    -- What the two colours mean. It follows the last event, and the advice follows it.
    local lost, back = T("本次伤害","This hit"), T("期间治疗","Healed since")
    local x = 26+K.measure(lost, 12)
    local key = K.frame("Frame", d, 12, 0, 380, 18)
    d.key = key
    K.block(key, 0, 5, 8, 8, "red")
    K.text(key, 12, 0, K.measure(lost, 12)+4, 18, lost, 12, "faint")
    K.block(key, x, 5, 8, 8, "green")
    K.text(key, x+12, 0, K.measure(back, 12)+4, 18, back, 12, "faint")
    d.missing = K.text(d, 12, 72, 380, 24, "", 12, "muted")
    d.card = K.panel(d, 12, 0, 380, 55, "surface")
    d.bar = K.block(d.card, 0, 0, 3, 55, "accent", "ARTWORK")
    d.advice = K.text(d.card, 14, 8, 356, 40, "", 13, "text", "LEFT", true)
    K.wheel(d, function(delta)
        local target = K.clamp(ui.offsetR+delta*2, d.visible or eventRows, d.total or 0)
        if target == ui.offsetR then return end
        ui.offsetR = target
        F.draw()
    end)
    return v
end
-- Health right after a hit. The recap gives health at the moment of the hit;
-- the part that went over is not health.
local function after(e)
    if not e or not e.hp then return end
    if e.heal then return e.hp+(e.amount or 0) end
    return e.fatal and 0 or math.max(0, e.hp-(e.amount or 0)+math.max(0, e.over or 0))
end
local function percent(share) return string.format("%d%%", math.floor(100*share+.5)) end
local function detail(d, s, row)
    d:SetShown(row ~= nil)
    if not row then return end
    d.icon:Unit(row)
    d.name:SetText(F.displayName(s, row))
    K.say(d.sub, F.time(row.time) .. (not row.unconfirmed and T(" 阵亡"," · Died")
        or row.class == "HUNTER" and T(" 待核实 · 可能是假死"," Unconfirmed · Possibly Feign Death")
        or T(" 待核实"," Unconfirmed")), row.unconfirmed and "gold" or "secondary")
    local list = row.entries or {}
    d.total = #list
    d.missing:SetText(#list > 0 and "" or (F.locked() and T("脱战后更新","Updates after combat") or T("无明细","No details")))
    -- Only what answers this very hit. Without that, the space stays empty. A
    -- long answer is shown whole and takes the place of the last events.
    local advice = not row.unconfirmed and F.advice(s, row.lastHit and row.lastHit.spell) or nil
    local tall = advice and K.fit(d.advice, advice, 356, 13) or 0
    local shown = eventRows-math.max(0, math.ceil((tall-40)/26))
    local y = 67+shown*26+6
    d.visible = shown
    d.key:SetShown(#list > 0 and row.top ~= nil)
    K.put(d.key, d, 12, y)
    d.card:SetShown(advice ~= nil)
    if advice then
        K.put(d.advice, d.card, 14, 8, 356, tall)
        K.put(d.card, d, 12, y+24)
        K.resize(d.card, 380, 16+tall)
        d.bar:SetHeight(16+tall)
    end
    ui.offsetR = K.clamp(ui.offsetR, shown, #list)
    for i, b in ipairs(d.rows) do
        local e = i <= shown and list[ui.offsetR+i] or nil
        b:SetShown(e ~= nil)
        if e then
            b.fatal:SetShown(e.fatal or false)
            b.when:SetText(e.delta and (e.delta < .05 and "0.0s" or string.format("-%.1fs", e.delta)) or "—")
            b.icon:File(e.icon)
            -- "Melee" alone does not say who hit.
            local by = F.actor(s, e)
            b.name:SetText(e.melee and by and (e.name .. " · " .. by) or e.name)
            local sign = e.amount and (e.heal and "+" or (e.hit and "-" or "")) or ""
            K.say(b.amount, e.amount and sign .. fmt(e.amount) or "", e.heal and "green" or (e.hit and "red" or "muted"))
            K.say(b.hp, e.share and percent(e.share) or (e.hp and fmt(e.hp) or ""), e.fatal and "text" or "muted")
            local last = after(list[ui.offsetR+i+1])
            if e.heal then paintHealth(b.gauge, row.top, e.hp, e.hp or 0)
            else paintHealth(b.gauge, row.top, e.hp, after(e), last) end
            b.tip = e.name .. (e.spell and "  #" .. e.spell or "") .. (by and "\n" .. by or "")
            if e.amount then b.tip = b.tip .. "\n" .. sign .. e.amount end
            if e.over and e.over > 0 then b.tip = b.tip .. T("  ·  过量伤害 ","  ·  Overkill ") .. e.over end
            if e.hp then b.tip = b.tip .. "\n" .. T("受击前生命","HP before") .. "  " .. e.hp .. (row.top and " / " .. row.top or "") end
        end
    end
    d.thumb.h = shown*26
    d.thumb.track:SetHeight(shown*26)
    K.slide(d.thumb, ui.offsetR, shown, #list)
end
function deaths.render(v, s, locked)
    local data, r = s.stats.Deaths, s.review
    local rows = data.rows
    K.restore(rows)
    K.reveal(visible, #rows)
    local line, span = v.line, s.duration and s.duration > 0 and s.duration
    line.title:SetText(not data.known and F.metric.Deaths.label .. "  ·  " .. T("无数据","No data")
        or T("阵亡","Deaths") .. "  " .. K.fallen(data) .. (data.pending and ("  ·  " .. data.pending .. T(" 待核实"," unconfirmed")) or ""))
    line.cluster:SetText(#r.group > 0 and (F.time(r.group[1].time) .. "   " .. #r.group .. T(" 人在 8 秒内阵亡"," deaths in 8s")) or "")
    line.to:SetText(span and F.time(span) or "")
    local function at(t) return 52+692*math.max(0, math.min(1, t/span)) end
    local banded = span and #r.group > 0 or false
    line.band:SetShown(banded)
    if banded then
        local from = at(r.group[1].time)
        K.put(line.band, line, from-3, 24, math.max(8, at(r.group[#r.group].time)-from+6), 18)
    end
    for i, mark in ipairs(line.marks) do
        local row = rows[i]
        local shown = span and row and row.time and row.time >= 0 and row.time <= span or false
        mark:SetShown(shown)
        if shown then
            local chosen = i == ui.selected
            K.put(mark, line, at(row.time)-1, chosen and 23 or 26, 3, chosen and 20 or 14)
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
            b.cap:SetShown(n == ui.selected)
            K.say(b.time, F.time(row.time), row.unconfirmed and "gold" or "red")
            b.icon:Unit(row)
            local name = F.displayName(s, row)
            b.name:SetText(name)
            local last = row.lastHit
            K.say(b.cause, row.unconfirmed and T("待核实","Unconfirmed") or (last and last.name or "—"),
                row.unconfirmed and "gold" or "secondary")
            b.share:SetText(last and last.share and percent(last.share) or "")
            paintHealth(b.gauge, row.top, last and last.hp, after(last))
            b.tip = name .. "\n" .. F.time(row.time) .. (last and "\n" .. F.spellLabel(s, last) or "")
        end
    end
    K.slide(v.thumb, ui.offset, visible, #rows)
    local tally, order = {}, {}
    for _, row in ipairs(rows) do
        local e = not row.unconfirmed and row.lastHit
        if e then
            local c = tally[e.name]
            if not c then c = {hit=e, names={}}; tally[e.name] = c; order[#order+1] = c end
            c.names[#c.names+1] = F.displayName(s, row)
        end
    end
    table.sort(order, function(a, b)
        if #a.names == #b.names then return a.hit.name < b.hit.name end
        return #a.names > #b.names
    end)
    v.why:SetShown(#order > 0)
    local y = top+21+math.min(visible, #rows)*26+12
    K.put(v.why, v, 8, y)
    K.put(v.rule, v, 0, y+19)
    v.rule:SetShown(#order > 0)
    for i, b in ipairs(v.causes) do
        local c = order[i]
        b:SetShown(c ~= nil)
        if c then
            K.put(b, v, 0, y+21+(i-1)*25)
            b.icon:File(c.hit.icon)
            b.name:SetText(c.hit.name)
            b.who:SetText(table.concat(c.names, T("、",", ")))
            b.count:SetText("×" .. #c.names)
            b.tip = c.hit.name .. "\n" .. table.concat(c.names, T("、",", "))
        end
    end
    v.empty:SetText(#rows > 0 and "" or data.known and not data.partial and T("无人阵亡","No deaths") or K.nothing(data))
    detail(v.detail, s, rows[ui.selected])
end
