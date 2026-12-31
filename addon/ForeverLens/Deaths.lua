-- Deaths: the fight as a line, who fell in which order, and the last seconds of the chosen member
-- from the game's own death recap. A record that waits for confirmation stays labelled.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
local deaths = {}
F.sections.Deaths = deaths
local visible, eventRows, pitch, causes = 12, 11, 27, 3
-- The card of the chosen member, and in it the track of the last seconds: a column for the scale,
-- the plot, and room behind the fall for the name of the last hit.
local side, wide, height, inner = 400, 420, 386, 396
local seconds, gut, live, dead, lane, high = 6, 38, 218, 140, 20, 84

local function choose(b)
    if not b.row then return end
    ui.selected, ui.offsetR = b.index, 0
    K.remember(b.row)
    F.draw()
end

-- The health of the last seconds in steps: the level between two events, what a hit took and what
-- had come back before the next one. Only blocks, so nothing depends on a mask.
local function track(d, x, y)
    local g = K.frame("Frame", d, x, y, inner, lane+high+24)
    K.block(g, gut+live+2, lane, dead-2, high, "red", "BACKGROUND", .06)
    for part = 0, 2 do
        local at = lane+high*part/2
        K.line(g, gut, at, inner-gut, false, part == 2 and "line" or "hair")
        if part < 2 then K.text(g, 0, at-8, gut-6, 16, part == 0 and "100%" or "50%", 11, "faint", "RIGHT") end
    end
    for s = 0, seconds, 2 do
        local at = gut+live*(1-s/seconds)
        K.line(g, at, lane+high, 4, true, "line")
        local label = s == 0 and T("阵亡","Died") or string.format(s == seconds and T("阵亡前 %d 秒","%d s before") or T("%d 秒","%d s"), s)
        local w = K.measure(label, 12)+2
        K.text(g, s == seconds and 0 or at-w/2, lane+high+6, w, 18, label, 12, s == 0 and "red" or "faint")
    end
    g.steps = {}
    for i = 1, 12 do
        g.steps[i] = {bed=K.block(g, 0, 0, 1, 1, "muted", "BACKGROUND", .09), level=K.block(g, 0, 0, 1, 2, "muted", "ARTWORK"),
            back=K.block(g, 0, 0, 3, 1, "green", "ARTWORK"), drop=K.block(g, 0, 0, 3, 1, "red", "OVERLAY")}
    end
    g.wire = K.block(g, 0, 0, 1, 1, "red", "ARTWORK", .55)
    g.most = K.flow(g, 0, 0, 100, 18, 2, 1)
    g.last = K.flow(g, gut+live+8, lane+high-23, dead-10, 18, 2, 1)
    return g
end
local function named(e) return {{{icon=e.icon}, {e.name, "secondary", gap=4, cut=true}, {F.whole(e.amount), "text", gap=5}}} end
-- Returns whether the health of any moment is known.
local function paintTrack(g, row)
    local list, after = row.entries, F.healthAfter
    local function across(e) return gut+math.floor(live*(1-e.delta/seconds)+.5) end
    local function level(hp) return lane+math.floor(high*(1-math.min(1, hp/row.top))+.5) end
    local function near(e) return e and e.delta and e.delta <= seconds end
    local bottom, some, most, last = lane+high, false, nil, nil
    for i, step in ipairs(g.steps) do
        local e, prior = list[i], list[i+1]
        -- Where the health is not known the line breaks.
        local drawn = near(e) and e.hp ~= nil
        local before = drawn and near(prior) and after(prior) or nil
        for _, part in pairs(step) do part:Hide() end
        if near(e) and e.hit and e.amount then
            if e.fatal then last = e elseif not most or e.amount > most.amount then most = e end
        end
        if drawn then
            some = true
            local x, from, to = across(e), level(e.hp), e.fatal and bottom or level(after(e))
            step.drop:Show()
            K.fill(step.drop, e.heal and "green" or "red")
            K.put(step.drop, g, x-1, math.max(lane, math.min(from, to)-1), 3, math.abs(to-from)+2)
            if before then
                local left, stood = across(prior)+2, level(before)
                -- Health that came back, or went without an event of its own, stands beside the hit.
                local moved = from ~= stood
                local right = x-1-(moved and 3 or 0)
                if right > left then
                    step.level:Show()
                    K.put(step.level, g, left, stood-1, right-left, 2)
                end
                step.bed:Show()
                K.put(step.bed, g, left-3, stood+1, math.max(1, x+2-left), bottom-stood-1)
                if moved then
                    step.back:Show()
                    K.fill(step.back, from < stood and "green" or "red", from < stood and 1 or .45)
                    K.put(step.back, g, x-4, math.max(lane, math.min(from, stood)-1), 3, math.abs(from-stood)+2)
                end
            end
        end
    end
    g.wire:SetShown(most ~= nil and most.hp ~= nil)
    if most then
        g.most.x = across(most)+5
        g.most:Set(named(most), inner-g.most.x)
        if most.hp then K.put(g.wire, g, across(most), lane-5, 1, math.max(1, level(most.hp)-lane+4)) end
    else g.most:Set({}) end
    g.last:Set(last and named(last) or {})
    return some
end

-- The columns of the events, from the right edge inwards. The name takes what they leave.
local heads = {{T("受击前生命","HP before"), 67}, {T("期间治疗","Healed"), 63}, {T("数值","Amount"), 52}}
local function card(v)
    local d = K.card(v, side, 56, wide, height, "panel", "hair")
    d.who = K.flow(d, 12, 12, inner, 24, 4, 1)
    d.full = K.flow(d, 12, 12, inner, 24, 2, 0, "RIGHT")
    d.missing = K.text(d, 12, 48, inner, 24, "", 12, "muted")
    d.track = track(d, 12, 44)
    d.table = K.frame("Frame", d, 12, 176, inner, 24)
    K.line(d.table, 0, 24, inner, false, "line")
    local first, x, spots = T("阵亡前","Before"), inner, {}
    d.heads = {}
    for i, h in ipairs(heads) do
        local w = math.max(h[2], K.measure(h[1], 12)+12)
        d.heads[i] = K.text(d.table, x-w, 0, w, 24, h[1], 12, "muted", "RIGHT")
        spots[i] = {x-w, w}
        x = x-w
    end
    local lead = math.max(50, K.measure(first, 12)+8)
    K.text(d.table, 0, 0, lead, 24, first, 12, "muted")
    K.text(d.table, lead, 0, x-lead, 24, T("承受","Event"), 12, "muted")
    d.rows = {}
    for i = 1, eventRows do
        local b = K.button(d, 12, 0, inner, pitch-1, "", nil, nil, "plain")
        b.when = K.text(b, 0, 0, lead, pitch-1, "", 12, "secondary")
        b.what = K.flow(b, lead, 0, x-lead, pitch-1, 2, 1)
        b.share = K.text(b, spots[1][1], 0, spots[1][2], pitch-1, "", 12, "text", "RIGHT")
        b.back = K.text(b, spots[2][1], 0, spots[2][2], pitch-1, "", 12, "green", "RIGHT")
        b.amount = K.text(b, x, 0, 10, pitch-1, "", 12, "text", "RIGHT")
        b.edge = x+spots[3][2]
        b.rule = K.line(b, 0, pitch-1, inner)
        b.tipSide = "ANCHOR_LEFT"
        d.rows[i] = b
    end
    d.thumb = K.thumb(d, wide-9, 201, pitch)
    d.answer = K.answer(d, 12, inner)
    K.wheel(d, function(delta)
        local target = K.clamp(ui.offsetR+delta*2, d.visible or eventRows, d.total or 0)
        if target == ui.offsetR then return end
        ui.offsetR = target
        F.draw()
    end)
    return d
end
function deaths.create(parent)
    local v = K.frame("Frame", parent, 0, 0, K.width, K.desk)
    v.strip = K.told(v, K.width)
    v.strip:SetHeight(42)
    v.strip.plate:Place(0, 0, K.width, 42)
    v.divide = K.block(v.strip, 0, 10, 1, 22, "red", "ARTWORK", .3)
    v.lane = K.lane(v.strip, 40, 9, 300, 2)
    local before = T("受击前生命","HP before")
    local span = K.measure(before, 12)+4
    local clock = T("时间","Time")
    local first = K.measure(clock, 12)+2
    local member = math.max(55, 12+first+6)
    v.heads = {K.text(v, 12, 56, first, 22, clock, 12, "faint"), K.text(v, member, 56, 168-member, 22, T("成员","Member"), 12, "faint"),
        K.text(v, 174, 56, 189-span, 22, T("最后一击","Last hit"), 12, "faint"), K.text(v, 371-span, 56, span, 22, before, 12, "faint", "RIGHT")}
    v.roll = K.roll(v, 0, 379, 26, visible, {time=10, unit=53, name=76, hit=172, share=323}, choose)
    for _, b in ipairs(v.roll.rows) do
        b.chosen = K.block(b, 0, 0, 375, 26, "pick", "BORDER")
        b.cap = K.block(b, 0, 0, 2, 26, "accent", "ARTWORK")
        b.track = K.block(b, 329, 11, 40, 4, "text", "ARTWORK", .08)
        b.gauge = K.block(b, 329, 11, 1, 4, "red", "OVERLAY")
    end
    v.thumb = K.thumb(v, 385, 78, 322)
    v.rule = K.line(v, 0, 411, 388)
    -- What did the killing, most deaths first. Who fell to it is in the tooltip.
    local label = T("死因","Killed by")
    v.first = 12+K.measure(label, 12)+8
    v.why = K.text(v, 12, 414, v.first-14, 26, label, 12, "faint")
    v.causes = {}
    for i = 1, causes do
        local b = K.button(v, 0, 414, 100, 26, "", nil, nil, "plain")
        b.line = K.flow(b, 4, 0, 200, 26, 2, 1)
        b.dot = K.text(v, 0, 414, 6, 26, "·", 12, "faint")
        v.causes[i] = b
    end
    K.wheel(v, function(delta)
        local target = K.clamp(ui.offset+delta*3, visible, #K.rows(F.current, "Deaths"))
        if target == ui.offset then return end
        ui.offset = target
        F.draw()
    end)
    v.detail = card(v)
    return v
end

local function paintEvent(b, s, row, list, n, last)
    local e, back = list[n], F.regained(list, n)
    local by = F.actor(s, e)
    b.rule:SetShown(not last)
    K.say(b.when, e.delta and string.format(T("%.1f 秒","%.1f s"), e.delta) or "—", e.fatal and "red" or "secondary")
    -- "Melee" alone does not say who hit.
    local parts = {{icon=e.icon, size=16}, {e.melee and by and e.name .. " · " .. by or e.name, "text", cut=true}}
    if (e.over or 0) > 0 then parts[3] = {string.format(T("过量 %s","Overkill %s"), F.whole(e.over)), "faint", gap=8, drop=1} end
    local amount = e.amount and (e.heal and "+" or "") .. F.whole(e.amount) or ""
    local span = K.measure(amount, 12)+2
    b.what:Set({parts}, b.edge-span-6-b.what.x)
    K.put(b.amount, b, b.edge-span, 0, span, pitch-1)
    K.say(b.amount, amount, e.heal and "green" or e.hit and "text" or "muted")
    b.back:SetText(back and "+" .. F.whole(back) or "")
    b.share:SetText(e.share and K.percent(e.share) or e.hp and F.whole(e.hp) or "")
    b.tip = e.name .. (e.spell and "  #" .. e.spell or "") .. (by and "\n" .. by or "")
    if e.amount then b.tip = b.tip .. "\n" .. (e.heal and "+" or "") .. F.whole(e.amount) end
    if (e.over or 0) > 0 then b.tip = b.tip .. "  ·  " .. string.format(T("过量 %s","Overkill %s"), F.whole(e.over)) end
    if e.hp then b.tip = b.tip .. "\n" .. T("受击前生命","HP before") .. "  " .. F.whole(e.hp) .. (row.top and " / " .. F.whole(row.top) or "") end
end
local function detail(d, s, row)
    local name, open = F.displayName(s, row), row.unconfirmed
    local parts = {{unit=row, size=22}, {name, nil, 16, class=row, gap=8, cut=true}}
    if row.mine and not F.db.hideNames then parts[3] = {F.me, "gold", gap=6} end
    parts[#parts+1] = {F.time(row.time) .. (open and T(" 待核实"," Unconfirmed") or row.sacrifice and "  ·  " .. K.given or T(" 阵亡"," · Died")),
        open and "gold" or row.sacrifice and "muted" or "red", gap=8}
    if open and row.class == "HUNTER" then parts[#parts+1] = {"· " .. T("可能是假死","maybe Feign Death"), "gold", gap=5, drop=1} end
    local full = row.top and {{{T("生命上限","Max health"), "faint"}, {F.whole(row.top), "secondary"}}} or {}
    -- Who it was and how certain the death is come first.
    if K.span({parts})+K.span(full)+12 > inner then full = {} end
    d.who:Set({parts}, inner-d.full:Set(full)-12)
    local list, text, own = row.entries or {}, F.lesson(s, row)
    local bottom = d.answer:Set(s, text, own, height-12)
    d.missing:SetText(#list > 0 and "" or F.locked() and T("脱战后更新","Updates after combat") or T("无明细","No details"))
    -- Without the health there is nothing to draw. Then the events have the room of the track.
    local scaled = row.top ~= nil and paintTrack(d.track, row)
    d.track:SetShown(scaled)
    local y = scaled and 176 or 44
    d.table:SetShown(#list > 0)
    -- What came back is told by the health as well.
    local health = false
    for _, e in ipairs(list) do health = health or e.hp ~= nil end
    d.heads[1]:SetShown(health)
    d.heads[2]:SetShown(health)
    K.put(d.table, d, 12, y)
    local shown = math.min(eventRows, math.floor((bottom-y-24)/pitch))
    d.visible, d.total = shown, #list
    ui.offsetR = K.clamp(ui.offsetR, shown, #list)
    for i, b in ipairs(d.rows) do
        local n = ui.offsetR+i
        local e = i <= shown and list[n] or nil
        b:SetShown(e ~= nil)
        if e then
            K.put(b, d, 12, y+25+(i-1)*pitch)
            paintEvent(b, s, row, list, n, i == shown or n == #list)
        end
    end
    d.thumb.y, d.thumb.h = y+25, shown*pitch
    K.slide(d.thumb, ui.offsetR, shown, #list)
end
-- Counts only. Fourteen names do not fit beside a spell, and they are in the list above.
local function why(v, s, rows)
    local tally, order = {}, {}
    for _, row in ipairs(rows) do
        local e = not row.unconfirmed and not row.sacrifice and row.lastHit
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
    v.rule:SetShown(#order > 0)
    local x = v.first
    for i, b in ipairs(v.causes) do
        local c, w = order[i], 0
        if c then
            local groups = {{{icon=c.hit.icon, size=16}, {c.hit.name, "text", cut=i == 1}, {tostring(#c.names), "red"}}}
            w = b.line:Set(groups, 380-x)+8
            -- The first cause is cut to the room there is. A later one that does not fit is left out.
            if i > 1 and x+w > 388 then c = nil end
        end
        b:SetShown(c ~= nil)
        b.dot:SetShown(c ~= nil and i > 1)
        if c then
            K.put(b.dot, v, x-5, 414)
            K.put(b, v, x, 414)
            K.resize(b, w, 26)
            b.tip = c.hit.name .. "\n" .. table.concat(c.names, T("、",", "))
            x = x+w+6
        else order = {} end
    end
end
function deaths.render(v, s)
    local rows, told = s.stats.Deaths.rows, F.verdict(s)
    K.restore(rows)
    local own = K.ownLine(visible, rows)
    local strip, groups = v.strip, K.sentence(s, told)
    strip:Tone(told)
    -- The line of the fight takes what the sentence leaves, and at least a third of the strip.
    local used = strip.line:Set(groups, 480)
    v.lane:Place(40+used+25, K.width-40-used-25-12)
    local drawn = v.lane:Set(s, ui.selected)
    v.divide:SetShown(drawn)
    K.put(v.divide, strip, 40+used+12, 10)
    K.fill(v.divide, told.tone, .3)
    -- A column that is empty from top to bottom has no name either.
    local hits, shares = false, false
    for _, row in ipairs(rows) do
        local hit = not row.unconfirmed and row.lastHit
        hits, shares = hits or hit and true or false, shares or hit and hit.share and true or false
    end
    for i, shown in ipairs({#rows > 0, #rows > 0, hits, shares}) do v.heads[i]:SetShown(shown) end
    v.roll:Set(s, 78, ui.offset, visible, function(b, row, n)
        local share, here = not row.unconfirmed and not row.sacrifice and row.lastHit and row.lastHit.share, n == ui.selected
        b.chosen:SetShown(here)
        b.cap:SetShown(here)
        b.track:SetShown(share and true or false)
        b.gauge:SetShown(share and share > 0 or false)
        if share then b.gauge:SetWidth(math.max(1, 40*share)) end
    end, own)
    K.slide(v.thumb, ui.offset, visible, #rows)
    why(v, s, rows)
    local row = rows[ui.selected]
    v.detail:SetShown(row ~= nil)
    if row then detail(v.detail, s, row) end
end
