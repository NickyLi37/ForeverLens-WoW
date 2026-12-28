-- My mana in one pull: how low the bar went and when, the fight in time, and every source in one
-- table. The curve exists only when the client let the addon read the bar. Without it the same
-- place says what was used and when.
local _, F = ...
if not F.active then return end
local T, K, M = F.T, F.kit, F.personalMana
local mine = {}
F.myMana = mine
local wide, edge = K.width, 16
-- The strip of time and the lane above it that names what the strip shades.
local long, lane = wide-2*edge, 18
local tones = {"power", "accent", "teal"}
local unknown = T("未归因","Unattributed")
local why = {gain=T("同时有其他回蓝","Another gain at the same time"), cast=T("同时在施法","A cast at the same time"),
    none=T("没有对得上的回升","No matching rise")}

local function percent(share) return math.floor(share*100+.5) .. "%" end
local function range(s)
    return s.low and (s.low == s.high and F.whole(s.low) or F.whole(s.low) .. "–" .. F.whole(s.high))
end
-- Potions share one word and one colour, and so do runes and gems. The three that brought most have a
-- colour each. Whatever follows them has none.
local function groups(fight)
    local list, by = {}, {}
    for i, s in ipairs(fight.rows) do
        if s.times then
            local name, whole = M.short(s)
            local g = by[name]
            if not g then
                g = {name=name, whole=whole, net=0, order=i}
                by[name], list[#list+1] = g, g
            end
            g.net = g.net+(s.net or 0)
        end
    end
    table.sort(list, function(a, b)
        if a.net ~= b.net then return a.net > b.net end
        return a.order < b.order
    end)
    for i, g in ipairs(list) do g.tone = tones[i] or "secondary" end
    return by, list
end
-- As many entries as there is room for. The tooltip has them all.
local function fitted(parts, room)
    local text = parts[1]
    for i = 2, #parts do
        local more, rest = text .. " · " .. parts[i], #parts-i
        if K.measure(more .. (rest > 0 and " +" .. rest or ""), 12) > room then return text .. " +" .. rest+1 end
        text = more
    end
    return text
end
local function above(tex, level)
    if tex.SetDrawLayer then tex:SetDrawLayer("OVERLAY", level) end
    return tex
end
-- The mark of the lowest reading, on the curve and beside its figure.
local function ring(parent, x, y)
    local r = {above(K.round(parent, x, y, 9, 9, "power", "OVERLAY", 1, "dot"), 2),
        above(K.round(parent, x+1.5, y+1.5, 6, 6, "panel", "OVERLAY", 1, "dot"), 3)}
    function r:Put(at, up)
        self[1]:SetShown(at ~= nil)
        self[2]:SetShown(at ~= nil)
        if not at then return end
        K.put(self[1], parent, at-4.5, up-4.5)
        K.put(self[2], parent, at-3, up-3)
    end
    return r
end
-- Something to point at that does nothing when it is clicked.
local function spot(parent, x, y, w, h)
    local b = K.button(parent, x, y, w, h, "", nil, nil, "plain")
    b.hover = nil
    return b
end

-- The fight as a strip of time, from blocks and from lines that are level or upright. A bare strip
-- has no curve and stands on ticks. A record has up to 180 runs. Of the rest the pools hold more
-- than a long fight brings, and the table has whatever is left over.
local function strip(card, y, tall, live)
    local t = K.frame("Frame", card, edge, y, long, lane+tall+36)
    t.tall, t.live = tall, live
    local foot = lane+tall
    t.levels = {}
    if live then
        for _, share in ipairs({0, .5, .8}) do K.line(t, 0, lane+math.floor(tall*share+.5), long) end
        for i, share in ipairs({.5, .8}) do
            t.levels[i] = K.text(t, 4, lane+tall*share-14, 32, 13, i == 1 and "50%" or "20%", 11, "muted")
        end
    else K.block(t, 0, lane, long, tall, "text", "BACKGROUND", .03) end
    K.line(t, 0, foot, long, false, "line", "ARTWORK")
    t.hours = {}
    for i = 1, 11 do
        t.hours[i] = {line=K.line(t, 0, live and lane or foot, live and tall+4 or 4, true, live and "hair" or "line"),
            label=K.text(t, 0, foot+27, 40, 13, "", 11, "faint", i == 1 and "LEFT" or "CENTER")}
    end
    t.runs = {}
    for i = 1, live and 180 or 0 do
        t.runs[i] = {bed=K.block(t, 0, 0, 1, 1, "power", "BACKGROUND", .1), top=K.block(t, 0, 0, 1, 1, "power", "ARTWORK"),
            jump=K.block(t, 0, 0, 1, 1, "power", "ARTWORK")}
    end
    if live then t.low = ring(t, 0, 0) end
    t.bands = {}
    for i = 1, 24 do
        local b = {bed=K.block(t, 0, lane, 1, tall, "muted", "BORDER", .13), first=K.line(t, 0, lane-5, tall+5, true),
            last=K.line(t, 0, lane, tall, true), icon=K.icon(t, 0, 1, 12), name=K.elide(K.text(t, 0, 0, 10, 15, "", 12, "muted")),
            spot=spot(t, 0, 0, 12, 15)}
        K.fill(b.first, "muted", .55)
        K.fill(b.last, "muted", .55)
        -- Where two buffs overlap, the pointer finds the one that began later.
        b.spot:SetFrameLevel(t:GetFrameLevel()+i)
        t.bands[i] = b
    end
    t.deaths = {}
    for i = 1, 3 do
        t.deaths[i] = {line=K.line(t, 0, lane-5, tall+9, true, "red", "ARTWORK"),
            skull=K.glyph(t, K.metricGlyph.Deaths, 0, 1, 12, "red"), label=K.text(t, 0, 0, 10, 17, "", 12, "red")}
    end
    t.ticks, t.marks = {}, {}
    for i = 1, 80 do t.ticks[i] = K.line(t, 0, foot-5, 10, true, "faint", "OVERLAY") end
    for i = 1, 43 do
        local b = spot(t, 0, foot+7, 16, 16)
        b.icon = K.icon(b, 0, 0, 16)
        b.plate = above(K.block(b, 6, 6, 11, 11, "ground", "OVERLAY"), 2)
        b.count = above(K.text(b, 4, 5, 15, 13, "", 11, "text", "CENTER"), 3)
        t.marks[i] = b
    end
    return t
end

-- Uses of one source that stand closer than an icon share it. Different ones move apart, and the
-- tick keeps the true time.
local function cluster(uses, x, most)
    local near, marks = 18, nil
    repeat
        marks = {}
        for _, u in ipairs(uses) do
            local last, at = marks[#marks], x(u.at)
            if last and at-last.first < near and (near > 18 or last[1].s == u.s) then
                last[#last+1], last.x = u, (last.first+at)/2
            else marks[#marks+1] = {u, x=at, first=at} end
        end
        near = near*2
    until #marks <= most
    for i = 2, #marks do marks[i].x = math.max(marks[i].x, marks[i-1].x+18) end
    local limit = long
    for i = #marks, 1, -1 do
        marks[i].x = math.min(marks[i].x, limit)
        limit = marks[i].x-18
    end
    return marks
end
local function paintStrip(t, fight, by)
    local length, tall, foot = math.max(fight.duration, 1), t.tall, lane+t.tall
    -- Whole pixels only. A curve of uneven lines looks broken.
    local px = K.px()
    local function snap(n) return math.floor(n/px+.5)*px end
    local thick = math.max(px, snap(1.5))
    local function x(at) return snap(math.max(0, math.min(long, at/length*long))) end
    local step = 3600
    for _, s in ipairs({5, 10, 15, 30, 60, 120, 300, 600, 1200}) do
        if s/length*long >= 80 then step = s; break end
    end
    for i, h in ipairs(t.hours) do
        local at = (i-1)*step
        h.line:SetShown(at <= length)
        h.label:SetShown(at <= length)
        if at <= length then
            K.put(h.line, t, x(at), t.live and lane or foot)
            K.put(h.label, t, i == 1 and 0 or x(at)-20, foot+27)
            h.label:SetText(F.time(at))
        end
    end
    -- The level holds until the next reading. A reading without a share is a death: the curve stops.
    local function height(share) return lane+1+snap((1-share)*(tall-2-thick)) end
    local n, before, lines = 0, nil, {}
    for i, r in ipairs(t.live and fight.level or {}) do
        local after = fight.level[i+1]
        local a, up = x(r.at), r.share and height(r.share)
        local w = x(after and after.at or length)-a
        -- What was read in the moment of the death has no length to draw.
        local run = up and (w > 0 or after and after.share) and t.runs[n+1]
        if run then
            n = n+1
            w = math.max(px, w)
            K.put(run.bed, t, a, up, w, foot-up)
            K.put(run.top, t, a, up, w, thick)
            local from = before or up
            K.put(run.jump, t, a, math.min(from, up), thick, math.abs(from-up)+thick)
            lines[#lines+1] = {a, a+w, up, up+thick}
            lines[#lines+1] = {a, a+thick, math.min(from, up), math.max(from, up)+thick}
            before = up
        else before = nil end
    end
    for i, run in ipairs(t.runs) do
        for _, tex in pairs(run) do tex:SetShown(i <= n) end
    end
    if t.low then t.low:Put(fight.low and x(fight.lowAt), fight.low and height(fight.low)+thick/2) end
    for _, at in ipairs(fight.deaths or {}) do lines[#lines+1] = {x(at), x(at)+1, lane, foot} end
    -- The scale stands at the left, or at the right when the curve runs through it there. A level that
    -- the curve never leaves has no room for it.
    for i, label in ipairs(t.levels) do
        local up = lane+tall*(i == 1 and .5 or .8)-14
        local function crossed(a)
            for _, r in ipairs(lines) do
                if r[1] < a+32 and r[2] > a and r[3] < up+13 and r[4] > up then return true end
            end
        end
        local right = crossed(4)
        label:SetShown(not (right and crossed(long-36)))
        K.put(label, t, right and long-36 or 4, up)
        label:SetJustifyH(right and "RIGHT" or "LEFT")
    end

    -- Names stand where they have room. A band whose name has none keeps its icon.
    local taken = {}
    local function claim(a, w)
        for _, s in ipairs(taken) do if a < s[2]+6 and a+w > s[1]-6 then return false end end
        if a < 0 or a+w > long then return false end
        taken[#taken+1] = {a, a+w}
        return true
    end
    for i, d in ipairs(t.deaths) do
        local at = fight.deaths and fight.deaths[i]
        local text = at and F.time(at) .. " " .. T("阵亡","Died") or ""
        local w = K.measure(text, 12)+2
        local a = at and x(at)
        local start = a and (a+5+16+w <= long and a+5 or a-5-16-w)
        local named = a and claim(start, 16+w) or false
        d.line:SetShown(at ~= nil)
        d.skull:SetShown(named)
        d.label:SetShown(named)
        if a then K.put(d.line, t, a, lane-5) end
        if named then
            K.put(d.skull, t, start, 1)
            K.put(d.label, t, start+16, 0, w, 17)
            d.label:SetText(text)
        end
    end
    local bands, uses = {}, {}
    for _, s in ipairs(fight.rows) do
        for _, w in ipairs(not s.steady and s.spans or {}) do bands[#bands+1] = {s=s, from=w.from, length=w.length} end
        for _, at in ipairs(s.times or {}) do uses[#uses+1] = {s=s, at=at, tone=by[M.short(s)].tone} end
    end
    local function sooner(a, b)
        if (a.from or a.at) ~= (b.from or b.at) then return (a.from or a.at) < (b.from or b.at) end
        return a.s.id < b.s.id
    end
    table.sort(bands, sooner)
    table.sort(uses, sooner)
    for i, b in ipairs(t.bands) do
        local w = bands[i]
        local a, z = w and x(w.from), w and x(w.from+w.length)
        for _, part in pairs(b) do part:SetShown(w ~= nil) end
        if w then
            K.put(b.bed, t, a, lane, math.max(px, z-a), tall)
            K.put(b.first, t, a, lane-5)
            K.put(b.last, t, z-px, lane)
            -- A name may be longer than its band. It ends where the next one begins.
            local name, after = M.short(w.s), bands[i+1]
            local whole = K.measure(name, 12)+2
            local span = math.min(whole, (after and x(after.from) or long)-a-21)
            local named = (span == whole or span >= 34) and claim(a+5, 15+span)
            K.put(b.name, t, a+20, 0, math.max(1, span), 15)
            b.name:SetText(named and name or "")
            b.icon:Move(a+5, 1)
            b.icon:SetShown(named or claim(a+5, 12))
            b.icon:File(M.icon(w.s.id))
            K.put(b.spot, t, a, 0, math.max(px, z-a), lane+tall)
            b.spot.tip = name .. "\n" .. F.time(w.from) .. "–" .. F.time(w.from+w.length)
        end
    end
    -- With more uses than ticks, those that stand closest share one.
    local apart, drawn, last = #uses > #t.ticks and long/(#t.ticks-1) or 0, 0, -long
    for _, u in ipairs(uses) do
        local at = x(u.at)
        if at-last >= apart then
            drawn, last = drawn+1, at
            K.put(t.ticks[drawn], t, at, foot-5)
            K.fill(t.ticks[drawn], u.tone)
        end
    end
    for i, tick in ipairs(t.ticks) do tick:SetShown(i <= drawn) end
    local marks = cluster(uses, x, #t.marks)
    for i, b in ipairs(t.marks) do
        local mark = marks[i]
        b:SetShown(mark ~= nil)
        if mark then
            K.put(b, t, mark.x-8, foot+7)
            b.icon:File(M.icon(mark[1].s.id))
            b.plate:SetShown(#mark > 1)
            b.count:SetText(#mark > 1 and tostring(#mark) or "")
            local lines = {}
            for n, u in ipairs(mark) do
                if n > 12 then lines[n] = "+" .. #mark-12; break end
                lines[n] = F.time(u.at) .. "  " .. M.label(u.s, fight)
            end
            b.tip = table.concat(lines, "\n")
        end
    end
end

-- The figures of a bar that could be read, and what the rises were made of.
local function live(v)
    local c = K.card(v, 0, 0, wide, 205)
    c.figures = {}
    for i = 1, 3 do
        c.figures[i] = {value=K.text(c, 0, 10, 10, 32, "", 26), unit=K.text(c, 0, 22, 10, 18, "", 12, "secondary"),
            label=K.text(c, 0, 42, 10, 16, "", 12, "muted")}
    end
    c.lowest = ring(c, 0, 0)
    c.rule = K.line(c, 0, 17, 38, true, "hair", "ARTWORK")
    c.sum = spot(c, 0, 11, 10, 20)
    c.sum.label = K.text(c.sum, 0, 0, 10, 20, T("法力回升总计","Total rises"), 12, "muted")
    c.sum.value = K.text(c.sum, 0, 0, 10, 20, "", 16, "power")
    c.sum.tip = T("含自然回复。同时花掉的法力会抵消一部分，可能比实际回蓝少。",
        "Includes passive regen. Mana spent at the same moment hides part of a gain, so the real amount can be higher.")
    c.track = K.block(c, 0, 33, 10, 8, "hair", "ARTWORK")
    c.parts = {}
    for i = 1, 5 do
        local part = {bar=K.block(c, 0, 33, 10, 8, "faint", "ARTWORK"), key=spot(c, 0, 43, 10, 18)}
        part.key.dot = K.round(part.key, 0, 5, 8, 8, "faint", "ARTWORK")
        part.key.name = K.elide(K.text(part.key, 13, 0, 10, 18, "", 12, "muted"))
        part.key.value = K.text(part.key, 0, 0, 10, 18, "", 12)
        c.parts[i] = part
    end
    c.strip = strip(c, 72, 64, true)
    return c
end
local function figure(c, i, x, value, unit, label)
    local f, lead = c.figures[i], i == 1 and 14 or 0
    local w, tail, below = K.measure(value, 26)+2, unit and K.measure(unit, 12)+2 or 0, K.measure(label, 12)+2
    K.put(f.value, c, x, 10, w, 32)
    K.put(f.unit, c, x+w+2, 22, math.max(1, tail), 18)
    K.put(f.label, c, x+lead, 42, below, 16)
    f.value:SetText(value)
    f.unit:SetText(unit or "")
    f.label:SetText(label)
    return x+math.max(w+2+tail, lead+below)+18
end
-- What the rises were made of: the first sources by name, the others together, and the remainder.
-- Also returns how wide all of it is.
local function compose(fight, list, named)
    local parts, rest, need = {}, 0, -12
    local function add(name, value, tone, tip, whole)
        if value <= 0 then return end
        local part = {name=name, value=value, tone=tone, tip=tip, whole=whole, figure=F.whole(value), span=K.measure(name, 12)+2}
        part.wide = K.measure(part.figure, 12)+2
        parts[#parts+1], need = part, need+13+part.span+5+part.wide+12
    end
    for i, g in ipairs(list) do
        if i <= named then add(g.name, g.net, g.tone, nil, g.whole) else rest = rest+g.net end
    end
    add(T("其他来源","Other sources"), rest, "secondary", nil, true)
    add(unknown, fight.other or 0, "faint", T("自然回复、没有匹配上的使用，以及插件读不到的触发。",
        "Passive regen, uses that were not matched, and procs the addon cannot see."), true)
    return parts, need
end
-- How wide the name of a spell may be. Every part keeps its figure and our own words stay whole, so
-- the longest names are cut. Zero says that the words alone have no room.
local function cap(parts, left)
    if left >= 0 then return wide end
    local names = {}
    for _, part in ipairs(parts) do
        if not part.whole then names[#names+1], left = part.span, left+part.span end
    end
    table.sort(names)
    for i, n in ipairs(names) do
        local limit = left/(#names-i+1)
        if n > limit then return math.max(0, limit) end
        left = left-n
    end
    return 0
end
local function paintLive(c, fight, by, list)
    local x = figure(c, 1, edge, fight.low and percent(fight.low) or "—", fight.low and F.time(fight.lowAt), T("最低蓝量","Lowest mana"))
    c.lowest:Put(edge+5.5, 50)
    x = figure(c, 2, x, fight.last and percent(fight.last) or "—", nil, fight.fallen and T("阵亡时","At death") or T("结束时","At the end"))
    x = figure(c, 3, x, fight.low and tostring(math.floor(fight.under+.5)) or "—", fight.low and T("秒","s"), T("低于 20%","Below 20%"))
    K.put(c.rule, c, x+2, 17)
    x = x+21
    -- Rather than cut a name to a stump, the smallest source joins the others.
    local room, named = wide-edge-x, #tones+1
    local parts, need, limit
    repeat
        named = named-1
        parts, need = compose(fight, list, named)
        limit = cap(parts, room-need)
    until limit >= 40 or named == 1
    for i = named+1, math.min(#list, #tones) do list[i].tone = "secondary" end
    local w = K.measure(c.sum.label:GetText(), 12)+2
    local total = fight.rise and F.whole(fight.rise) or "—"
    K.put(c.sum, c, x, 11, w+8+K.measure(total, 16)+2, 20)
    K.put(c.sum.label, c.sum, 0, 0, w, 20)
    K.put(c.sum.value, c.sum, w+6, 0, K.measure(total, 16)+2, 20)
    c.sum.value:SetText(total)
    c.track:SetShown(#parts == 0)
    K.put(c.track, c, x, 33, room, 8)
    local at, from, whole = x, x, room-2*(#parts-1)
    for i, part in ipairs(c.parts) do
        local p = parts[i]
        part.bar:SetShown(p ~= nil)
        part.key:SetShown(p ~= nil)
        if p then
            local span = math.max(2, whole*p.value/fight.rise)
            K.put(part.bar, c, from, 33, math.min(span, x+room-from), 8)
            K.fill(part.bar, p.tone)
            from = from+span+2
            local name = p.whole and p.span or math.min(limit, p.span)
            K.put(part.key, c, at, 43, 13+name+5+p.wide, 18)
            K.fill(part.key.dot, p.tone)
            K.put(part.key.name, part.key, 13, 0, name, 18)
            part.key.name:SetText(p.name)
            K.put(part.key.value, part.key, 13+name+4, 0, p.wide, 18)
            part.key.value:SetText(p.figure)
            part.key.tip = p.name .. "  " .. p.figure .. (p.tip and "\n" .. p.tip or "")
            at = at+13+name+5+p.wide+12
        end
    end
    paintStrip(c.strip, fight, by)
end

-- The client kept the bar to itself. What was used stands in place of the figures.
local function veiled(v)
    local c = K.card(v, 0, 0, wide, 160)
    c.tiles = {}
    for i = 1, 7 do
        local b = spot(c, edge, 12, 74, 48)
        b.icon = K.icon(b, 0, 2, 24)
        b.about = K.text(b, 0, 2, 10, 26, "≈", 19, "gold")
        b.count = K.text(b, 32, -2, 42, 32, "", 26)
        b.name = K.elide(K.text(b, 0, 30, 74, 16, "", 12, "muted"))
        c.tiles[i] = b
    end
    c.more = spot(c, edge, 14, 30, 26)
    K.ink(c.more.caption, "muted")
    c.eye = K.glyph(c, "unseen", 0, 19, 14, "muted")
    c.reason = K.text(c, 0, 17, 10, 18, "", 12, "secondary", "RIGHT")
    c.caution = K.text(c, 0, 41, 10, 18, "", 12, "muted", "RIGHT")
    c.strip = strip(c, 71, 20, false)
    return c
end
local function paintVeiled(c, fight, by)
    local reason = fight.hidden and T("这一场蓝条被客户端隐藏","The client hid the mana bar in this fight")
        or T("这一场没有读到蓝量","No mana was read in this fight")
    local caution = T("部分触发可能不可见，横线不代表零","Some procs may be missing. A dash is not zero.")
    local w1, w2 = K.measure(reason, 12)+2, K.measure(caution, 12)+2
    local list, seen, step = {}, {}, 80
    for _, s in ipairs(fight.rows) do
        if s.count > 0 then
            local name = M.short(s)
            local g = seen[name]
            if not g then
                g = {s=s, name=name, count=0}
                seen[name], list[#list+1] = g, g
                step = math.max(step, K.measure(name, 12)+10)
            end
            g.count, g.about = g.count+s.count, g.about or s.inferred or s.guess
        end
    end
    -- The words stand at the right. With nothing to count they take the place of the tiles.
    local right = #list > 0
    K.put(c.eye, c, right and wide-edge-w1-20 or edge, 19)
    K.put(c.reason, c, right and wide-edge-w1 or edge+20, 17, w1, 18)
    K.put(c.caution, c, right and wide-edge-w2 or edge, 41, w2, 18)
    for text, value in pairs({[c.reason]=reason, [c.caution]=caution}) do
        text:SetText(value)
        text:SetJustifyH(right and "RIGHT" or "LEFT")
    end
    -- Long names widen the tiles as far as that text allows. What has no tile is counted.
    local room = wide-edge-math.max(w1+20, w2)-6-edge
    local n = math.min(#list, #c.tiles, math.floor(room/80))
    if n < #list and n*80+30 > room then n = n-1 end
    step = math.max(80, math.min(step, math.floor(room/math.max(1, n))))
    c.more:SetShown(n < #list)
    if n < #list then
        local names = {}
        for i = n+1, #list do names[#names+1] = list[i].name .. "  " .. (list[i].about and "≈" or "") .. list[i].count end
        K.put(c.more, c, edge+n*80, 14)
        c.more.caption:SetText("+" .. #names)
        c.more.tip = table.concat(names, "\n")
        step = 80
    end
    for i, b in ipairs(c.tiles) do
        local g = i <= n and list[i] or nil
        b:SetShown(g ~= nil)
        if g then
            K.put(b, c, edge+(i-1)*step, 12, step-6, 48)
            b.name:SetWidth(step-6)
            b.icon:File(M.icon(g.s.id))
            b.about:SetShown(g.about ~= nil)
            local w = g.about and K.measure("≈", 19)+1 or 0
            K.put(b.about, b, 32, 3, math.max(1, w), 26)
            K.put(b.count, b, 32+w, -2, 42-w, 32)
            b.count:SetText(tostring(g.count))
            b.name:SetText(g.name)
            b.tip = g.name .. "  " .. (g.about and "≈" or "") .. g.count
        end
    end
    paintStrip(c.strip, fight, by)
end

-- One table for both. The last columns hold what the state of the bar allows to say.
local rowTall, most, few = 26, 8, 6
local function sheet(v)
    local d = K.frame("Frame", v, 0, 169, wide, 25+most*rowTall)
    K.text(d, edge, 0, 186, 24, T("回蓝来源","Mana source"), 12, "muted")
    K.text(d, 205, 0, 60, 24, T("次数","Count"), 12, "muted", "RIGHT")
    K.text(d, 285, 0, 150, 24, T("使用时间","When"), 12, "muted")
    d.net = K.text(d, 440, 0, 281, 24, "", 12, "muted", "RIGHT")
    d.last = K.text(d, 0, 0, 10, 24, "", 12, "muted", "RIGHT")
    K.line(d, 0, 24, wide, false, "line")
    d.empty = K.text(d, edge, 25, wide-2*edge, rowTall, T("没有看到回蓝来源","No mana source was seen"), 12, "muted")
    d.rows = {}
    for i = 1, most do
        local b = spot(d, 0, 25+(i-1)*rowTall, wide, rowTall)
        b.icon = K.icon(b, edge, 4, 18)
        b.tile = K.block(b, edge, 4, 18, 18, "surface", "ARTWORK")
        b.gem = K.glyph(b, "gem", edge+3, 7, 12, "muted")
        above(b.gem, 1)
        b.name = K.elide(K.text(b, 42, 0, 180, rowTall, "", 12))
        b.about = K.text(b, 0, 0, 10, rowTall, "≈", 12, "gold", "RIGHT")
        b.count = K.text(b, 0, 0, 10, rowTall, "", 12, "text", "RIGHT")
        b.time = K.elide(K.text(b, 285, 0, 100, rowTall, "", 12, "secondary"))
        b.aside = K.elide(K.text(b, 385, 0, 10, rowTall, "", 12, "faint"))
        b.note = K.elide(K.text(b, 400, 0, 10, rowTall, "", 12, "muted", "RIGHT"))
        b.net = K.text(b, 0, 0, 10, rowTall, "", 12, "power", "RIGHT")
        b.last = K.text(b, 722, 0, wide-edge-722, rowTall, "", 12, "secondary", "RIGHT")
        b.rule = K.line(b, 0, rowTall-1, wide)
        b.tipSide = "ANCHOR_CURSOR"
        d.rows[i] = b
    end
    d.thumbs = {[most]=K.thumb(d, wide-4, 27, most*rowTall-4), [few]=K.thumb(d, wide-4, 27, few*rowTall-4)}
    K.wheel(d, function(delta)
        v.skip = K.clamp(v.skip+delta, d.visible or most, #(v.fight and v.fight.rows or {}))
        F.draw()
    end)
    return d
end
local function evidence(s)
    if s.inferred then return T("物品消耗","Item used") end
    if s.seconds and not s.expected then return T("增益","Buff") end
    if s.id == 450554 or s.id == 20353 or s.id == 23684 then return T("触发","Proc") end
    return T("施法","Cast")
end
local function times(list)
    local out = {}
    for i, at in ipairs(list) do
        if i > 40 then out[i] = "+" .. #list-40; break end
        out[i] = F.time(at)
    end
    return table.concat(out, " · ")
end
-- Everything the row leaves out, and how its figures were found.
local function details(s, label, when)
    local lines = {label .. "  #" .. s.id}
    local function add(text) lines[#lines+1] = text end
    if s.mp5 then
        for _, item in ipairs(s.items or {}) do add(M.label(item) .. "  +" .. item.mp5) end
        add(T("不含附魔与法力之油，实得无法单独读出。","Without enchants and mana oil. The actual gain cannot be read on its own."))
        return table.concat(lines, "\n")
    end
    if not when then
        add(T("已装备","Equipped") .. " · " .. T("未见触发","No proc seen"))
        return table.concat(lines, "\n")
    end
    add(s.times and times(s.times) or table.concat(when, " · "))
    add(T("记录依据","Evidence") .. "  " .. evidence(s))
    if s.low then add(T("理论回蓝","Potential") .. "  " .. range(s)) end
    if s.matched then add(T("匹配次数","Matched") .. "  " .. s.matched .. "/" .. s.count) end
    for i, miss in ipairs(s.missed or {}) do
        if i > 8 then add("+" .. #s.missed-8); break end
        add(F.time(miss.at) .. "  " .. why[miss.why])
    end
    if s.capped then add(T("触顶时只能读到补满的那一部分。","When the bar fills up, only the part that fits is read.")) end
    if s.charge then add(T("耗蓝校正加回了同一刻施法花掉的法力，不计入总计。","Adjusted adds back the mana a cast took at the same moment. It is not part of the total.")) end
    if s.during then add(T("期间回升包含这段时间里的所有来源。","Rises include every source while the buff was up.")) end
    if s.times and not s.low then add(T("数值无法单独读出，算在「未归因」里。","The amount cannot be read on its own. It counts as Unattributed.")) end
    if s.inferred then add(T("没有读到施法，按背包数量和冷却推断。","No cast was read. Inferred from the bag count and the cooldown.")) end
    if s.expected then add(T("≈ 时长按技能默认持续推算，未直接读到增益。","≈ Length taken from the spell. The buff was not read.")) end
    if s.guess then add(T("施法记录未注明目标，也可能给了别人。","The cast named no target. It may have gone to somebody else.")) end
    return table.concat(lines, "\n")
end
local function paintRow(b, s, fight, measured, ruled)
    local label = M.label(s, fight)
    local folded = s.items ~= nil
    b.icon:SetShown(not folded)
    b.tile:SetShown(folded)
    b.gem:SetShown(folded)
    if not folded then b.icon:File(M.icon(s.id, s.mp5)) end
    b.rule:SetShown(ruled)
    local when
    if s.times then
        when = {}
        for i, at in ipairs(s.times) do when[i] = F.time(at) end
    elseif s.spans then
        when = {}
        for i, w in ipairs(s.spans) do
            when[i] = string.format(T("%s 起 %s 秒","%s for %s s"), F.time(w.from), (s.expected and "≈" or "") .. math.floor(w.length+.5))
        end
    end
    K.say(b.name, label, (when or s.mp5) and "text" or "muted")
    local count = s.count > 0 and tostring(s.count) or "—"
    local w = K.measure(count, 12)+2
    K.put(b.count, b, 265-w, 0, w, rowTall)
    K.say(b.count, count, s.count > 0 and "text" or "faint")
    b.about:SetShown(s.inferred ~= nil or s.guess ~= nil)
    K.put(b.about, b, 265-w-14, 0, 14, rowTall)

    -- From the right: the figures, what goes with them, and the times with the room that is left.
    local right, notes, tone = wide-edge, {}, "muted"
    if measured then
        local net = s.net and (s.inferredNet and "≈" or "") .. F.whole(s.net) or "—"
        local fraction = s.matched and s.matched .. "/" .. s.count or "—"
        w = K.measure(net, 12)+2
        K.put(b.net, b, 721-w, 0, w, rowTall)
        K.say(b.net, net, s.net and "power" or "faint")
        K.say(b.last, fraction, s.matched and "secondary" or "faint")
        K.put(b.last, b, 722, 0, wide-edge-722, rowTall)
        right = 721-w-10
        if s.capped then notes[1] = string.format(T("触顶 %d 次","Capped %d×"), s.capped) end
        if s.charge then
            notes[#notes+1], tone = T("耗蓝校正","Adjusted") .. " ≈" .. F.whole(s.net+s.charge), "gold"
        elseif s.during then
            notes[#notes+1] = T("期间回升","Rises") .. " " .. F.whole(s.during) .. " · " .. unknown .. " " .. F.whole(s.duringOther)
        elseif s.matched == 0 then
            local reason = s.missed[1].why
            for _, miss in ipairs(s.missed) do if miss.why ~= reason then reason = nil; break end end
            notes[#notes+1] = reason and why[reason]
        end
    else
        local text = not s.mp5 and range(s)
        K.say(b.last, text or "—", text and "gold" or "faint")
        w = K.measure(b.last:GetText(), 12)+2
        K.put(b.last, b, wide-edge-w, 0, w, rowTall)
        right = wide-edge-w-12
    end
    b.net:SetShown(measured)
    local note = table.concat(notes, " · ")
    local span = note ~= "" and math.min(K.measure(note, 12)+2, right-285-100) or 0
    b.note:SetShown(span > 0)
    if span > 0 then
        K.put(b.note, b, right-span, 0, span, rowTall)
        K.say(b.note, note, tone)
        right = right-span-12
    end
    local room, text = right-285, nil
    if s.items and not s.hasSet then text = string.format(T("共 %d 件 · 每 5 秒恢复 %d 点法力","%d items · %d mana per 5 s"), #s.items, s.mp5)
    elseif s.mp5 then text = string.format(T("每 5 秒恢复 %d 点法力","%d mana per 5 s"), s.mp5)
    elseif when then text = fitted(when, room)
    else text = T("未见触发","No proc seen") end
    local taken = math.min(room, K.measure(text, 12)+2)
    K.put(b.time, b, 285, 0, taken, rowTall)
    K.say(b.time, text, when and "secondary" or "muted")
    local aside = s.inferred and string.format(T("背包里少了 %d 个","%d gone from the bags"), s.inferred) or ""
    local left = room-taken-10
    b.aside:SetShown(aside ~= "" and left >= 60)
    K.put(b.aside, b, 285+taken+8, 0, math.max(1, math.min(left, K.measure(aside, 12)+2)), rowTall)
    b.aside:SetText(aside)
    b.tip = details(s, label, when)
end

-- Why there is nothing to show for the fight in the header.
local function absent(locked)
    local s = F.current
    if M.noMana() then
        return T("当前职业不使用法力。切换到「团队导入」可查看队伍回蓝。","This class does not use mana. Switch to Team import to inspect your group.")
    elseif locked and (not s or s.dirty) then return T("脱战后更新","Updates after combat")
    elseif not s then return T("下一场首领战会自动记录，脱战后在这里查看。","Your next boss fight is recorded. Look here after combat.")
    elseif not s.result then return T("只记录首领战的回蓝。","Only boss fights are recorded.") end
    return T("没有这一场的回蓝记录。记录保留到重载界面或退出游戏。","No mana record for this fight. Records last until you reload or log out.")
end
-- What is missing from the record: one line, or the word for it with the lines in the tooltip.
local gaps = {max=T("法力上限变化，前后 0.2 秒未计","maximum mana changed, 0.2 s around it left out"),
    twin=T("同时少了几种消耗品，未计入","several items went at once, not counted"),
    full=T("之后没有再记录","nothing recorded after this")}
local function missing(fight)
    local lines, by = {}, {}
    for _, g in ipairs(fight.gaps or {}) do
        local line = by[g.why]
        if not line then
            line = {why=g.why}
            by[g.why], lines[#lines+1] = line, line
        end
        line[#line+1] = F.time(g.at)
    end
    for i, line in ipairs(lines) do
        local text = table.concat(line, " · ", 1, math.min(4, #line)) .. (#line > 4 and " +" .. #line-4 or "")
        lines[i] = text .. " " .. gaps[line.why]
    end
    if #lines == 0 then return end
    return #lines == 1 and lines[1] or T("记录不完整","Partial record"), #lines > 1 and table.concat(lines, "\n") or nil
end

function mine.create(parent)
    local v = K.frame("Frame", parent, 0, 30, wide, K.desk-30)
    v.skip = 0
    v.sheet = sheet(v)
    v.drop = K.glyph(v, "mana", wide/2-14, 104, 28, "faint")
    v.none = K.text(v, 70, 144, wide-140, 44, "", 14, "secondary", "CENTER", true)
    return v
end
-- Returns what stands at the end of the line above: the text, its colour and its tooltip.
function mine.render(v, locked)
    -- The record belongs to the fight in the header. Before there is one, the latest names itself.
    local fight
    if F.current then fight = M.forReport(F.current) else fight = M.latest end
    if v.fight ~= fight then v.fight, v.skip = fight, 0 end
    local measured = fight and fight.level ~= nil or false
    -- Each state of the bar has a card of its own. Most characters only ever see one of them.
    if measured and not v.live then v.live = live(v) end
    if fight and not measured and not v.veiled then v.veiled = veiled(v) end
    if v.live then v.live:SetShown(measured) end
    if v.veiled then v.veiled:SetShown(fight ~= nil and not measured) end
    v.sheet:SetShown(fight ~= nil)
    v.drop:SetShown(not fight)
    v.none:SetShown(not fight)
    if not fight then v.none:SetText(absent(locked)); return end
    local by, list = groups(fight)
    if measured then paintLive(v.live, fight, by, list) else paintVeiled(v.veiled, fight, by) end
    local d = v.sheet
    K.put(d, v, 0, measured and 214 or 169)
    d.visible = measured and few or most
    d.net:SetText(measured and T("同期净增","Net rise") or "")
    K.put(d.last, d, measured and 722 or 440, 0, wide-edge-(measured and 722 or 440), 24)
    d.last:SetText(measured and T("匹配次数","Matched") or T("理论回蓝 · 未计蓝量上限","Potential · before the mana cap"))
    d.empty:SetShown(#fight.rows == 0)
    v.skip = K.clamp(v.skip, d.visible, #fight.rows)
    for i, b in ipairs(d.rows) do
        local s = i <= d.visible and fight.rows[v.skip+i] or nil
        b:SetShown(s ~= nil)
        if s then paintRow(b, s, fight, measured, i < math.min(d.visible, #fight.rows-v.skip)) end
    end
    for n, thumb in pairs(d.thumbs) do K.slide(thumb, v.skip, n, n == d.visible and #fight.rows or 0) end

    local parts = {}
    if not F.current then parts[1] = fight.name .. "  ·  " .. (fight.clock or "—") .. "  ·  " .. F.time(fight.duration) end
    local gap, all = missing(fight)
    parts[#parts+1] = gap
    return table.concat(parts, "  ·  "), gap and "gold" or "muted", all
end
