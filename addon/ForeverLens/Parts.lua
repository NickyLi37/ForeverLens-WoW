-- The pieces that the pages of a fight share: a line of words and icons, the heading of a list, the
-- rows of members and of deaths, the fight as a line, and the way a sentence gets into the chat.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui

-- One line of words, figures and icons. It is made of groups with a dot between them, and a group
-- of parts: {text, colour, size}, {icon=file} or {unit=row}. "gap" is the room before a part,
-- "sink" sets small words on the line of a large figure, and "class" writes a name in the colour of
-- its class. A line that is too long gives up the parts and groups with the highest "drop" first,
-- then it cuts the part marked "cut".
local Flow = {}
local dot = {"·", "faint"}
local function lay(groups, level)
    local line, total = {}, 0
    for _, group in ipairs(groups) do
        local first = true
        for _, part in ipairs((group.drop or 0) <= level and group or {}) do
            if (part.drop or 0) <= level then
                if first and #line > 0 then
                    dot.wide = K.measure("·", 12)
                    line[#line+1], total = dot, total+6+dot.wide
                end
                if #line > 0 then total = total+(part.gap or 6) end
                line[#line+1], total, first = part, total+part.wide, false
            end
        end
    end
    return line, total
end
local function weigh(groups)
    local deep = 0
    for _, group in ipairs(groups) do
        deep = math.max(deep, group.drop or 0)
        for _, part in ipairs(group) do
            part.wide = part[1] and K.measure(part[1], part[3]) or part.size or 14
            deep = math.max(deep, part.drop or 0)
        end
    end
    return deep
end
-- How wide a line is with all of its parts.
function K.span(groups)
    local _, total = lay(groups, weigh(groups))
    return total
end
function Flow.Set(f, groups, room)
    room = room or f.w
    local level = weigh(groups)
    local line, total = lay(groups, level)
    while total > room and level > 0 do
        level = level-1
        line, total = lay(groups, level)
    end
    f.cut = total > room
    for _, part in ipairs(line) do
        if part.cut and total > room and part.wide > 20 then
            local wide = math.max(20, part.wide-(total-room))
            part.wide, total = wide, total-part.wide+wide
        end
    end
    local at, word, icon = f.right and f.x+f.w-total or f.x, 0, 0
    for i, part in ipairs(line) do
        if i > 1 then at = at+(part.gap or 6) end
        if part[1] then
            word = word+1
            local label = f.words[word]
            if label.em ~= part[3] then label.em = part[3]; K.font(label, part[3]) end
            -- The box is a little wider than its text, away from the edge the line is set against.
            K.put(label, f.parent, f.right and at-2 or at, f.y+(part.sink or 0), part.wide+2, f.h)
            label.elide = part.cut
            label:SetText(part[1])
            if part.class then K.classInk(label, part.class) else K.ink(label, part[2] or "text") end
            label:Show()
        else
            icon = icon+1
            local ic, size = f.icons[icon], part.wide
            ic.size = size
            ic:Move(at, f.y+(f.h-size)/2)
            if part.unit then ic:Unit(part.unit) else ic:File(part.icon) end
            ic:Show()
        end
        at = at+part.wide
    end
    for i = word+1, #f.words do f.words[i]:SetText(""); f.words[i]:Hide() end
    for i = icon+1, #f.icons do f.icons[i]:Hide() end
    f.total = total
    return total
end
function K.flow(parent, x, y, w, h, words, icons, align)
    local f = {parent=parent, x=x, y=y, w=w, h=h, right=align == "RIGHT", words={}, icons={}, Set=Flow.Set}
    for i = 1, words do f.words[i] = K.text(parent, x, y, 1, h, "", 12, "text", align) end
    for i = 1, icons or 0 do f.icons[i] = K.icon(parent, x, y, 14) end
    return f
end

-- The heading of a list. Its symbol stands over the ranks, its name over the names, and its figures
-- end where those of the rows do. The arrow stays with the name of one that leads somewhere.
local Heading = {}
function Heading.Set(b, title, figures)
    local room, span = b.wide-b.right-b.lead, K.measure(title, 14)
    local used = b.figures:Set(figures or {}, math.max(40, room-span-24))
    span = math.min(span, room-used-22)
    K.put(b.caption, b, b.lead, 0, span+2, 24)
    b.caption:SetText(title)
    K.put(b.arrow, b, b.lead+span+3, 7, 10, 10)
    b.after = b.lead+span+19
end
function K.heading(parent, x, y, w, metric, action, left, right)
    local b = K.button(parent, x, y, w, 24, "", action, nil, "plain")
    left = left or 0
    b.wide, b.right, b.lead = w, right or 6, left+20
    b.glyph = K.glyph(b, K.metricGlyph[metric], left, 5, 14, K.metricTone[metric])
    b.caption:SetJustifyH("LEFT")
    K.font(b.caption, 14)
    b.arrow = K.glyph(b, "next", 0, 7, 10, "faint")
    b.arrow:SetShown(action ~= nil)
    b:SetEnabled(action ~= nil)
    b.figures = K.flow(b, b.lead, 0, w-b.right-b.lead, 24, 7, 0, "RIGHT")
    b.Set = Heading.Set
    return b
end
-- A link under a list, in the column of its names.
function K.more(parent, x, y, action)
    local b = K.link(parent, x, y, 24, "", action)
    function b:Say(value, limit) K.relabel(self, value, limit) end
    return b
end

-- A member row: rank, icon, name, bar and figures. The bars of a list begin in one line, after the
-- longest name, as far as that leaves something of a bar. No number ever stands on a colour. A
-- short list gets taller rows: Fit moves every part to the new height.
local Row = {}
function Row.Fit(b, tall, names)
    names = names or 0
    if b.tall == tall and b.names == names then return end
    local big = tall >= 30
    local size, thick, left = big and 24 or 16, big and 7 or 5, big and 54 or 44
    b.tall, b.names, b.left, b.size, b.pic = tall, names, left, big and 13 or 12, size
    for _, part in ipairs({b, b.hover, b.chosen, b.mark, b.rank}) do part:SetHeight(tall) end
    b.icon.size = size
    b.icon:Move(22, (tall-size)/2)
    local room = b.edge-12-left
    local name = math.min(math.max(names, 52, math.floor(room*.52)), room-16)
    b.start, b.reach = left+name+6, room-name
    K.put(b.track, b, b.start, (tall-thick)/2, b.reach, thick)
    K.put(b.bar, b, b.start, (tall-thick)/2, 1, thick)
    K.font(b.name, b.size)
    for _, cell in ipairs(b.cells) do
        cell:SetHeight(tall)
        K.font(cell, b.size)
    end
end
-- A column of counts is as wide as the largest of its list needs it, with "least" for its place on
-- the page. Bars and names get the rest.
function Row.Count(b, most, size)
    local cell = b.cells[1]
    local span = math.max(b.least, K.measure(F.whole(most), size)+2)
    if b.span == span then return end
    b.span, b.edge, b.tall = span, b.last-span, nil
    K.put(cell, b, b.edge, 0, span, cell:GetHeight())
end
function K.memberRow(parent, x, y, w, h, cols, action)
    local b = K.button(parent, x, y, w, h, "", action, nil, "plain")
    b.wide, b.edge, b.cells = w, w, {}
    b.chosen = K.round(b, 0, 0, w, h, "pick", "BACKGROUND")
    b.mark = K.block(b, 0, 0, 2, h, "accent", "BORDER")
    b.chosen:Hide()
    b.mark:Hide()
    b.track = K.block(b, 0, 0, 1, 1, "text", "BORDER", .07)
    b.bar = K.block(b, 0, 0, 1, 1, nil, "ARTWORK")
    b.rank = K.text(b, 0, 0, 15, h, "", 11, "faint", "RIGHT")
    b.icon = K.icon(b, 22, 0, 16)
    b.name = K.elide(K.text(b, 44, 0, 10, h, "", 12))
    b.me = K.text(b, 44, 0, 10, h, F.me, 12, "gold")
    b.meWidth = K.measure(F.me, 12)+2
    for i, c in ipairs(cols) do
        b.cells[i] = K.text(b, c[1], 0, c[2], h, "", 12, c[3] or "text", "RIGHT")
        b.edge = math.min(b.edge, c[1])
    end
    b.least, b.last = cols[1][2], cols[1][1]+cols[1][2]
    b.Fit, b.Count = Row.Fit, Row.Count
    b:Fit(h)
    return b
end
-- The tallest rows with which a whole list still fits. A raid gets the smallest.
local pitches = {40, 32, 28, 24}
function K.pitch(count, room)
    for _, tall in ipairs(pitches) do
        if count*tall <= room then return tall end
    end
    return 20
end
-- The room that the longest name of a list needs, with the word behind the player's own.
function K.nameRoom(s, rows, size)
    local most, me = 0, K.measure(F.me, 12)+6
    for _, row in ipairs(rows) do
        most = math.max(most, K.measure(F.displayName(s, row), size)+2+(row.mine and not F.db.hideNames and me or 0))
    end
    return most
end
function K.paintMember(b, s, row, rank, value, top, chosen)
    b.rank:SetText(rank and tostring(rank) or "")
    b.icon:Unit(row)
    local name = F.displayName(s, row)
    local mine = row.mine and not F.db.hideNames or false
    local filled = value and top and top > 0 and value > 0 or false
    -- Without a bar the name has its room as well. "most" is set where something else follows it.
    local room = (b.most or (filled and b.start or b.edge)-6-b.left)-(mine and b.meWidth+4 or 0)
    local span = math.min(K.measure(name, b.size)+2, room)
    K.put(b.name, b, b.left, 0, span, b.tall)
    b.name:SetText(name)
    b.me:SetShown(mine)
    if mine then K.put(b.me, b, b.left+span+4, 0, b.meWidth, b.tall) end
    b.bar:SetShown(filled)
    b.track:SetShown(filled)
    if filled then
        local r, g, c = K.classRGB(row)
        b.bar:SetColorTexture(r, g, c, 1)
        b.bar:SetWidth(math.max(2, b.reach*math.min(1, value/top)))
    end
    b.chosen:SetShown(chosen or false)
    b.mark:SetShown(chosen or false)
    K.ink(b.rank, chosen and "accent" or "faint")
end
-- An enemy or an ability is no rank in a list: no number, no bar, and the figures take what they need.
function K.paintFact(b, s, row, first, second)
    local right = b.wide-6
    for i, value in ipairs({second, first}) do
        local cell = b.cells[3-i]
        local span = math.max(cell.least or 0, K.measure(value or "", 12)+2)
        K.put(cell, b, right-span, 0, span, b.tall)
        cell:SetText(value or "")
        right = right-span-6
    end
    b.edge = right+6
    K.paintMember(b, s, row)
end

-- What stands in place of the last hit of somebody who died to save another.
K.given = T("主动牺牲","Sacrifice")
-- One death: when, who, the last hit and the health before it. "at" says where each part begins.
-- Without a place for the hit it stands at the right edge and takes what it needs.
function K.deathRow(parent, x, y, w, h, at, action)
    local b = K.button(parent, x, y, w, h, "", action, nil, "plain")
    b.wide, b.tall, b.spots = w, h, at
    b.time = K.text(b, at.time, 0, 40, h, "", 12)
    b.icon = K.icon(b, at.unit, (h-16)/2, 16)
    b.name = K.elide(K.text(b, at.name, 0, 10, h, "", 12))
    b.me = K.text(b, at.name, 0, K.measure(F.me, 12)+2, h, F.me, 12, "gold")
    b.pic = K.icon(b, at.hit or 0, (h-14)/2, 14)
    b.hit = K.elide(K.text(b, at.hit or 0, 0, 10, h, "", 12, "secondary"))
    b.share = K.text(b, (at.share or 38)-38, 0, 38, h, "", 12, "text", "RIGHT")
    b.tipSide = "ANCHOR_LEFT"
    return b
end
function K.percent(share) return string.format("%d%%", math.floor(100*share+.5)) end
-- One death in a tooltip: when it was and what did it.
local function record(s, row)
    local hit, what = row.lastHit, T("无明细","No details")
    if row.unconfirmed then what = T("待核实","Unconfirmed")
    elseif row.sacrifice then what = K.given .. "  ·  " .. hit.name
    elseif hit then what = F.spellLabel(s, hit) end
    return F.time(row.time) .. "  ·  " .. what
end
-- "loud" is for the deaths of the first cluster. The rest of a wipe follows from it.
function K.paintDeath(b, s, row, loud)
    local at, hit = b.spots, row.lastHit
    local name, open, given = F.displayName(s, row), row.unconfirmed, row.sacrifice
    local word = open and T("待核实","Unconfirmed") or given and K.given or hit and hit.name or ""
    K.say(b.time, F.time(row.time), open and "gold" or loud and not given and "red" or "muted")
    b.icon:Unit(row)
    local x, room = at.hit, nil
    if x then room = at.share and at.share-38-x-18 or b.wide-6-x-18
    else
        room = math.min(K.measure(word, 12)+2, math.floor((b.wide-at.name)*.55))
        x = b.wide-6-room-(open and 0 or 18)
    end
    local pictured = not open and hit ~= nil
    b.pic:SetShown(pictured)
    if pictured then
        b.pic:Move(x, (b.tall-14)/2)
        b.pic:File(hit.icon)
    end
    K.put(b.hit, b, x+(pictured and 18 or 0), 0, room, b.tall)
    K.say(b.hit, word, open and "gold" or given and "muted" or "secondary")
    local mine = row.mine and not F.db.hideNames or false
    local span = math.min(K.measure(name, 12)+2, x-6-at.name-(mine and b.me:GetWidth()+4 or 0))
    K.put(b.name, b, at.name, 0, span, b.tall)
    b.name:SetText(name)
    K.classInk(b.name, row)
    b.me:SetShown(mine)
    if mine then K.put(b.me, b, at.name+span+4, 0) end
    b.share:SetText(at.share and not open and not given and hit and hit.share and K.percent(hit.share) or "")
    b.tip = name .. "\n" .. record(s, row)
end
-- A death: when and to what. A certain one comes before one that may be feigned. Whoever was raised
-- and fell again has the first one on the line and every one in the tooltip.
local function fallen(s, row)
    local death, count = K.own(s.stats.Deaths, row.person)
    if not death then return nil, {{{count and "0" or "—", "faint"}}}, {} end
    local open, hit, given, lines = death.unconfirmed, death.lastHit, death.sacrifice, {}
    for _, other in ipairs(s.stats.Deaths.rows) do
        if other == death or other.person == row.person and not other.unconfirmed then lines[#lines+1] = record(s, other) end
    end
    local when = {F.time(death.time) .. (open and T(" 待核实"," Unconfirmed") or ""), open and "gold" or given and "muted" or "red", gap=8}
    if open or not hit then return death, {{when}}, lines end
    return death, {{{icon=hit.icon}, {given and K.given or hit.name, given and "muted" or "secondary", gap=5, cut=true}, when}}, lines
end
-- The key is one of the figures.
local function amount(s, key, row, current)
    local data = s.stats[key]
    local rate = K.rate(key, data)
    -- The same reading as in the table of a small group: 0 is known, a dash is not.
    local found, count = K.own(data, row.person)
    -- Two sources with one identity: neither is this member's figure for certain.
    if (count or 0) > 1 then found, count = nil, nil end
    if current then found, count = row, 1 end
    local value = found and K.value(found, rate) or count == 0 and 0 or nil
    local text = rate and K.pace(value) or (key == "Interrupts" or key == "Dispels") and value and F.whole(value) or F.fmt(value)
    -- Two counts share a line. One of thousands, which no fight has, would give way to its name.
    local parts = {{text, (value or 0) > 0 and "text" or "faint", gap=8, cut=true}}
    -- What it was that could have been avoided. The amount is that of all of it, so behind the worst
    -- ability stands how many others are in it.
    local list, lines = key == "AvoidableDamageTaken" and found and F.hazards(s, found) or {}, {}
    if list[1] then parts = {{icon=list[1].icon}, {list[1].name, "secondary", gap=5, cut=true}, parts[1]} end
    if list[2] then table.insert(parts, 3, {"+" .. #list-1, "muted", gap=5}) end
    for i, e in ipairs(list) do lines[i] = e.name .. "  " .. F.whole(e.amount) end
    return found and (value or 0) > 0 and found or nil, {parts}, lines, rate
end
-- One figure of a member: its name, what it was where that is known, and the amount. A click leads
-- to the member on the page of that figure. "current" is the figure of the page it stands on and
-- leads nowhere. "place" adds the rank.
local Figure = {}
function Figure.Set(b, s, row, current, place)
    local found, groups, lines, rate
    if b.key == "Deaths" then found, groups, lines = fallen(s, row) else found, groups, lines, rate = amount(s, b.key, row, current) end
    for n, other in ipairs(place and found and s.stats[b.key].rows or {}) do
        if other == found then table.insert(groups[1], 1, {string.format(T("第 %d 名","#%d"), n), "muted", drop=1}) end
    end
    b:Lead(not current and found or nil)
    local label = rate or F.metric[b.key].label
    if b.key == "Deaths" and #lines > 1 then label = label .. " ×" .. #lines end
    local span = K.measure(label, 12)+2
    b.label:SetText(label)
    b.label:SetWidth(span)
    b.value:Set(groups, b.room-span)
    -- Several of them, or a name that had to be cut.
    b.tip = (lines[2] or lines[1] and b.value.cut) and table.concat(lines, "\n") or nil
end
function Figure.Lead(b, row)
    b.row = row
    b:SetEnabled(row ~= nil)
    if not row then K.leave(b) end
    b.arrow:SetShown(row ~= nil and not b.bare)
end
-- "bare" is a figure with another one behind it, whose arrow stands for both.
function K.figure(parent, key, x, y, w, h, visit, bare)
    visit = visit or K.visit
    local b = K.button(parent, x, y, w, h, "", function(self) if self.row then visit(self.key, self.row) end end, nil, "plain")
    b.key, b.Set, b.Lead, b.bare, b.room = key, Figure.Set, Figure.Lead, bare, w-(bare and 14 or 30)
    b.label = K.text(b, 4, 0, w-8, h, "", 12, "muted")
    b.value = K.flow(b, 4, 0, w-(bare and 8 or 22), h, 3, 1, "RIGHT")
    b.arrow = K.glyph(b, "next", w-14, (h-10)/2, 10, "faint")
    b.tipSide = "ANCHOR_LEFT"
    return b
end
-- The player's own row in the first table that has one.
function F.myself(s)
    for _, meta in ipairs(F.metrics) do
        for _, row in ipairs(s.stats[meta.key].rows) do if row.mine then return row end end
    end
end
-- The player's own fight in four lines, whatever place he took: what he made and in which place, what
-- he could have avoided, when and to what he fell, and what he stopped. A small group has a table
-- with everybody in it. Without a fight nothing is shown. Returns where the next thing begins.
local Mine = {}
function Mine.Set(m, s, y)
    local row = s and (s.people or 0) > 6 and F.myself(s) or nil
    for _, b in ipairs(m.all) do b:SetShown(row ~= nil) end
    if not row then return y end
    local hits, heals = K.own(s.stats.DamageDone, row.person), K.own(s.stats.HealingDone, row.person)
    m.rate.key = heals and (not hits or heals.amount > hits.amount) and "HealingDone" or "DamageDone"
    m.head.icon:Unit(row)
    K.put(m.head, m.parent, m.x, y)
    y = y+24
    for _, line in ipairs(m.lines) do
        for i, b in ipairs(line) do
            K.put(b, m.parent, m.x+b.from, y)
            b:Set(s, row, false, b == m.rate)
        end
        y = y+m.tall
    end
    -- Both counts of the last line are on one page.
    local stops, cures = m.lines[4][1], m.lines[4][2]
    local to = stops.row or cures.row
    stops:Lead(to)
    cures:Lead(to)
    -- The way to the own skills, also for somebody who made neither damage nor healing.
    m.head.row = m.rate.row
    m.head:SetEnabled(m.head.row ~= nil)
    m.head.arrow:SetShown(m.head.row ~= nil)
    return y
end
function K.mine(parent, x, w, tall, visit)
    local m = {parent=parent, x=x, tall=tall, Set=Mine.Set}
    local head = K.button(parent, x, 0, w, 24, "", function(self) if self.row then (visit or K.visit)(m.rate.key, self.row) end end, nil, "plain")
    m.head = head
    head.icon = K.icon(head, 4, 4, 16)
    local title = T("我这一场","My pull")
    local span = K.measure(title, 14)+2
    K.text(head, 26, 0, span, 24, title, 14)
    head.arrow = K.glyph(head, "next", 27+span, 7, 10, "faint")
    local function line(key, from, wide, bare)
        local b = K.figure(parent, key, x+from, 0, wide, tall, visit, bare)
        b.from = from
        return b
    end
    m.rate = line("DamageDone", 0, w)
    -- The two counts share the last line. Each has the room of its name and of three digits. What is
    -- left over stands between them first, so that nobody takes the one for the other.
    local least = {}
    for i, key in ipairs({"Interrupts", "Dispels"}) do least[i] = K.measure(F.metric[key].label, 12)+(i == 1 and 36 or 52) end
    local spare = math.max(0, w-least[1]-least[2])
    local first = least[1]+math.floor(math.max(0, spare-20)/2)
    local second = first+math.min(20, spare)
    m.lines = {{m.rate}, {line("AvoidableDamageTaken", 0, w)}, {line("Deaths", 0, w)}, {line("Interrupts", 0, first, true), line("Dispels", second, w-second)}}
    m.all = {head}
    for _, set in ipairs(m.lines) do for _, b in ipairs(set) do m.all[#m.all+1] = b end end
    m.high = 24+#m.lines*tall
    return m
end
-- The deaths in their order. The first cluster stands in a frame of its own, set off from those
-- who fell before it and after it. "skip" of them are scrolled past and "shown" have room. "each"
-- paints what only one page has on its rows. "own" is a death further down that takes the last
-- place. Returns where the list ends.
local Roll = {}
function Roll.Set(l, s, y, skip, shown, each, own)
    local rows, group = s.stats.Deaths.rows, s.review.group
    local from, to, top, closed = 0, -1, nil, false
    for i, row in ipairs(rows) do
        if row == group[1] then from = i end
        if row == group[#group] then to = i end
    end
    for i, b in ipairs(l.rows) do
        local n = own and i == shown and own or skip+i
        local row = i <= shown and rows[n] or nil
        b.row, b.index = row, n
        b:SetShown(row ~= nil)
        if row then
            local inside = n >= from and n <= to
            local after = own and i == shown-1 and own or n+1
            if inside and not top then
                y = i > 1 and y+6 or y
                top, y = y, y+2
            end
            K.put(b, l.parent, l.x+2, y)
            K.paintDeath(b, s, row, inside or #group == 0)
            if each then each(b, row, n) end
            y = y+b.tall
            if inside and (after > to or i == shown) then
                l.frame:Place(l.x, top, l.w, y+2-top)
                y, closed = y+8, true
            end
        end
    end
    l.frame:SetShown(closed)
    return y
end
function K.roll(parent, x, w, h, count, at, action)
    local l = {parent=parent, x=x, w=w, rows={}, Set=Roll.Set}
    l.frame = K.plate(parent, x, 0, w, h, 4)
    l.frame:Paint("red", "red", .08, .28)
    for i = 1, count do l.rows[i] = K.deathRow(parent, x+2, 0, w-4, h, at, action) end
    return l
end
-- How many people fell. Whoever was brought back and fell again is one of them, not two.
function K.crew(s)
    local seen, fell = {}, 0
    for _, row in ipairs(s.stats.Deaths.rows) do
        if not row.unconfirmed and not (row.person and seen[row.person]) then
            fell = fell+1
            if row.person then seen[row.person] = true end
        end
    end
    -- Members who left are no longer told apart. Then only the size of the group is known.
    local people = (s.hidden or 0) == 0 and s.people or 0
    return fell, people >= fell and people > 0 and people or s.size
end
-- "3 / 20 人" for the heading over the deaths, and the records that wait for confirmation.
function K.toll(s)
    local data = s.stats.Deaths
    if K.fallen(data) == "—" and not data.pending then return {{{"—", "muted"}}} end
    local fell, people = K.crew(s)
    local groups = {}
    -- A record that waits may be a death, so nobody says "none" beside it.
    if fell > 0 or not data.pending then
        groups[1] = {{tostring(fell), fell > 0 and "red" or "muted"}}
        if people then groups[1][2] = {string.format(T("/ %d 人","/ %d"), people), "muted", gap=4, drop=1} end
    end
    if data.pending then groups[#groups+1] = {{data.pending .. T(" 待核实"," unconfirmed"), "gold"}} end
    return groups
end

-- The fight as a line: a mark for every death, and the first cluster from its first to its last.
local Lane = {}
function Lane.Place(l, x, w)
    if l.x == x and l.w == w then return end
    l.x, l.w = x, w
    K.put(l.from, l.parent, x, l.y)
    K.put(l.to, l.parent, x+w-36, l.y)
    K.put(l.line, l.parent, x+40, l.y+11, w-80, 2)
end
function Lane.Set(l, s, chosen)
    local rows, group = s.stats.Deaths.rows, s.review.group
    local d = s.duration and s.duration > 0 and s.duration
    local shown = d and #rows > 0 or false
    for _, part in ipairs({l.from, l.to, l.line}) do part:SetShown(shown) end
    l.to:SetText(d and F.time(d) or "")
    local thick = math.max(l.mark, K.px())
    local start, reach = l.x+40, l.w-80
    local function at(time) return start+(reach-thick)*math.max(0, math.min(1, time/d)) end
    l.band:SetShown(shown and #group > 0)
    if shown and #group > 0 then
        local from = at(group[1].time)-3
        K.put(l.band, l.parent, from, l.y+3, at(group[#group].time)+thick+3-from, 18)
    end
    for i, mark in ipairs(l.marks) do
        local row = shown and rows[i]
        local time = row and row.time
        mark:SetShown(time and true or false)
        if time then
            local this = i == chosen
            local wide, tall = this and thick+1 or thick, this and 20 or 14
            K.put(mark, l.parent, at(time)-(wide-thick)/2, l.y+(24-tall)/2, wide, tall)
            K.fill(mark, this and "text" or row.unconfirmed and "gold" or row.sacrifice and "muted" or "red")
        end
    end
    return shown
end
function K.lane(parent, x, y, w, mark)
    local l = {parent=parent, x=x, y=y, w=w, mark=mark or 1, marks={}, Set=Lane.Set, Place=Lane.Place}
    l.from = K.text(parent, x, y, 36, 24, "00:00", 11, "muted")
    l.to = K.text(parent, x+w-36, y, 36, 24, "", 11, "muted", "RIGHT")
    l.line = K.block(parent, x+40, y+11, w-80, 2, "text", "BORDER", .14)
    l.band = K.block(parent, x+40, y+3, 1, 18, "red", "ARTWORK", .22)
    for i = 1, 40 do l.marks[i] = K.block(parent, x+40, y+5, 1, 14, "red", "OVERLAY") end
    return l
end

-- The verdict as a line: who fell before the cluster, the cluster itself, and the hit it fell to.
-- The longer sentence about all deaths before half of the group was down needs the room of the rest.
function K.sentence(s, v)
    local groups, long = {}, v.long
    if v.earlier then groups[1] = {{v.earlier, "secondary"}, drop=long and 3 or 1} end
    if v.when then groups[#groups+1] = {{v.when, "text", 14}, drop=long and 1 or nil} end
    groups[#groups+1] = {{v.count, "text", 14}, drop=long and 1 or nil}
    if v.who then groups[#groups+1] = {{F.displayName(s, v.who), class=v.who}, drop=long and 2 or nil} end
    if v.hit then
        local cause = {}
        if v.lead then cause[1] = {v.lead, "secondary"} end
        cause[#cause+1] = {icon=v.hit.icon}
        cause[#cause+1] = {v.hit.name, "text", cut=true}
        if (v.tail or "") ~= "" then cause[#cause+1] = {v.tail, "secondary", gap=1} end
        groups[#groups+1] = cause
    end
    return groups
end
-- This attempt against the one before it, by the time at which the raid began to die.
function K.comparison(s)
    local c = F.pulls.compare(s.pull)
    if not c then return {} end
    local groups = {{{string.format(c.tonight and T("今晚第 %d 次","Attempt %d tonight") or T("第 %d 次","Attempt %d"), c.count), "secondary"}, drop=3}}
    if c.fell then groups[#groups+1] = {{T("集中减员","Death cluster"), "muted"}, {c.fell, "text"}, drop=1} end
    if c.before then groups[#groups+1] = {{T("上一次","Previous"), "muted"}, {c.before, "secondary"}, drop=2} end
    return groups
end

-- One sentence for the group, and nothing else: no name, no verdict. The button is there only for
-- a sentence, says where it goes, and rests for three seconds after a line.
local Sender = {}
function Sender.Set(b, text, right, y)
    b.sentence, b.channel = text, F.share.channel()
    b:SetShown(text ~= nil)
    if not text then return 0 end
    local label = F.share.label(b.channel)
    local w = K.measure(label, 12)+36
    K.resize(b, w, 22)
    K.put(b, b.host, right-w, y)
    K.put(b.caption, b, 26, 0, w-32, 22)
    b.caption:SetText(label)
    b.spot = {right, y}
    K.can(b, not F.demo and F.share.able(text))
    return w
end
function K.sender(parent)
    local b
    b = K.button(parent, 0, 0, 80, 22, "", function()
        if F.share.resting or F.locked() or F.demo or not b.sentence then return end
        local text = b.sentence
        -- A line that did not go out can still be pasted by hand.
        local function paste()
            if ui.root:IsVisible() and ui.menu ~= "clip" then ui.clip = text; F.toggleMenu("clip") end
        end
        if F.share.send(text, b.channel, function() if b:IsVisible() then F.draw() end end, paste) then F.draw() else paste() end
    end, nil, "field")
    b.host, b.Set = parent, Sender.Set
    b.glyph = K.glyph(b, "horn", 9, 5, 12, "red")
    b.caption:SetJustifyH("LEFT")
    b:SetScript("OnEvent", function() if b.sentence and b:IsVisible() then b:Set(b.sentence, b.spot[1], b.spot[2]) end end)
    pcall(b.RegisterEvent, b, "GROUP_ROSTER_UPDATE")
    return b
end
-- What answers a hit, at the foot of a card: a sentence that can go to the group, and the way to
-- the guide. What one member took in a few seconds is nobody else's business and only shown.
-- Returns where the content above it has to end.
local Answer = {}
function Answer.Set(b, s, text, own, bottom)
    b:SetShown(text ~= nil)
    if not text then return bottom end
    local lines = K.fit(b.advice, K.clauses(text, b.wide-43, 12), b.wide-43, 12)+2
    b.advice:SetHeight(lines)
    -- Which bosses have a guide is known once the guides are loaded. The click loads them.
    local boss = not own and F.moduleEnabled("guide") and F.bossFor(s)
    b.boss = boss and (boss.guide or not F.journalImpl) and boss or nil
    b.guide:SetShown(b.boss ~= nil)
    local x, y = b.wide-8, 8+lines+4
    if b.boss then
        x = x-b.guide:GetWidth()
        K.put(b.guide, b, x, y)
        x = x-12
    end
    b.send:Set(not own and text or nil, x, y)
    local tall = own and lines+16 or y+30
    b:SetHeight(tall)
    b.plate:Place(0, 0, b.wide, tall)
    K.put(b, b.host, b.left, bottom-tall)
    return bottom-tall-8
end
function K.answer(parent, x, w)
    local b = K.frame("Frame", parent, x, 0, w, 62)
    b.host, b.left, b.wide = parent, x, w
    b.plate = K.plate(b, 0, 0, w, 62, 4)
    b.plate:Paint("surface", "surface")
    K.glyph(b, "bulb", 8, 10, 15, "gold")
    b.advice = K.text(b, 31, 8, w-43, 20, "", 12, "text", "LEFT", true)
    b.send = K.sender(b)
    b.guide = K.link(b, 0, 0, 22, T("看攻略","Guide"), function() F.openGuide(tostring(b.boss.encounter)) end)
    b.Set = Answer.Set
    return b
end
local clip = {}
F.menus.clip = clip
function clip.create(root)
    local box = K.popover(root, (K.width-460)/2, 190, 460, 104, F.closeMenu)
    -- The game's Mac client copies with the Command key. Its fonts have no sign for it.
    local keys = F.call(IsMacClient) and "Cmd+C" or T("Ctrl+C","Ctrl+C")
    K.text(box, 14, 8, 432, 32, string.format(T("按 %s 复制，再粘贴到聊天框。","Press %s to copy, then paste it into chat."), keys), 12, "muted", "LEFT", true)
    K.round(box, 12, 44, 436, 48, "surface")
    local edit = K.frame("EditBox", box, 22, 48, 416, 40)
    box.edit = edit
    edit:SetAutoFocus(false)
    edit:SetMultiLine(true)
    K.font(edit, 13)
    K.ink(edit, "text")
    local function close()
        F.closeMenu()
        F.draw()
    end
    edit:SetScript("OnEscapePressed", close)
    edit:SetScript("OnEnterPressed", close)
    box:SetScript("OnHide", function() edit:ClearFocus() end)
    return box
end
function clip.opened(box)
    box.edit:SetText(ui.clip or "")
    box.edit:SetFocus()
    box.edit:HighlightText()
end
function clip.render() end

-- What happened, how it compares, and below it what answers the hit that did it.
local Strip = {}
function Strip.Tone(p, v)
    p.plate:Paint(v.tone, v.tone, .13, .32)
    K.tint(p.sign, v.tone)
    K.reglyph(p.sign, v.tone == "green" and "check" or v.when and "skull" or "alert")
end
function Strip.Set(p, s)
    local v, wide = F.verdict(s), p.wide
    p:Tone(v)
    local groups, right = K.sentence(s, v), K.comparison(s)
    local need = K.span(groups)
    local used = p.right:Set(right, math.max(0, wide-54-need-20))
    p.line:Set(groups, wide-54-(used > 0 and used+20 or 0))
    p.bulb:SetShown(v.advice ~= nil)
    p.advice:SetShown(v.advice ~= nil)
    local tall = 42
    if v.advice then
        local w = p.send:Set(v.advice, wide-14, 36)
        local room = wide-54-w-16
        local lines = K.fit(p.advice, K.clauses(v.advice, room, 12), room, 12)
        lines = math.max(22, lines+4)
        tall = 46+lines
        K.put(p.advice, p, 40, 36, room, lines)
        p.send:Set(v.advice, wide-14, 36+(lines-22)/2)
    else p.send:Set() end
    p.plate:Place(0, 0, wide, tall)
    p:SetHeight(tall)
    return tall
end
-- A line in the colour of the verdict. The page of the deaths puts the fight beside it.
function K.told(parent, w)
    local p = K.frame("Frame", parent, 0, 0, w, 68)
    p.wide = w
    p.plate = K.plate(p, 0, 0, w, 68, 4)
    p.sign = K.glyph(p, "skull", 14, 12, 18, "red")
    p.line = K.flow(p, 40, 10, w-54, 22, 10, 1)
    p.Tone = Strip.Tone
    return p
end
-- The same strip with the comparison and the answer, for the overview.
function K.strip(parent, w)
    local p = K.told(parent, w)
    p.Set = Strip.Set
    p.bulb = K.glyph(p, "bulb", 15, 40, 15, "gold")
    p.right = K.flow(p, 40, 10, w-54, 22, 8, 0, "RIGHT")
    p.advice = K.text(p, 40, 36, 400, 22, "", 12, "text", "LEFT", true)
    p.send = K.sender(p)
    return p
end
