-- The overview of a party. Six lists of one to five rows would leave most of the page empty and
-- scatter one person over it, so up to six people get one table with every metric.
local _, F = ...
if not F.active then return end
local T, K, ui, fmt = F.T, F.kit, F.ui, F.fmt
local party = {}
F.party = party
local columns = {
    {"DamageDone", 92}, {"HealingDone", 92}, {"DamageTaken", 92}, {"AvoidableDamageTaken", 92},
    {"Interrupts", 78}, {"Dispels", 78}, {"Deaths", 84},
}
local headTall, footTall, inner = 24, 34, 52

function party.create(parent)
    local v = K.frame("Frame", parent, 0, 0, K.width, K.desk)
    v.strip = K.strip(v, K.width)
    local t = K.frame("Frame", v, 0, 0, K.width, K.desk)
    v.table = t
    K.text(t, 52, 0, 150, headTall, T("成员","Member"), 12, "faint")
    K.line(t, 0, headTall-1, K.width)
    t.heads, t.rows, t.totals = {}, {}, {}
    local x = K.width
    for i = #columns, 1, -1 do
        local key, w = columns[i][1], columns[i][2]
        x = x-w
        local b = K.button(t, x, 0, w, headTall-1, "", function() K.visit(key) end, nil, "plain")
        b.key, b.x0, b.wide = key, x, w
        b.glyph = K.glyph(b, K.metricGlyph[key], 0, 5, 14, K.metricTone[key])
        b.caption:SetJustifyH("RIGHT")
        t.heads[i] = b
    end
    for i = 1, 6 do
        local b = K.button(t, 0, 0, K.width, inner, "", function(self) K.visit(self.metric, self.row) end, nil, "plain")
        -- Rows grow with the space a small party leaves. Their content stays in the middle.
        b.pad = K.frame("Frame", b, 0, 0, K.width, inner)
        b.icon = K.icon(b.pad, 8, 9, 34)
        b.name = K.elide(K.text(b.pad, 52, 7, 150, 20, "", 14))
        b.me = K.text(b.pad, 52, 7, 10, 20, F.me, 12, "gold")
        b.main, b.cells = {}, {}
        for n = 1, 3 do
            b.main[n] = {icon=K.icon(b.pad, 52+(n-1)*55, 29, 15), share=K.text(b.pad, 71+(n-1)*55, 28, 36, 17, "", 12, "muted")}
        end
        for n, head in ipairs(t.heads) do
            local right = head.x0+head.wide-6
            local cell = {text=K.text(b.pad, head.x0, 8, head.wide-6, 20, "", 14, "text", "RIGHT")}
            if n <= 4 then
                cell.track = K.block(b.pad, right-72, 35, 72, 4, "text", "BORDER", .07)
                cell.bar = K.block(b.pad, right-72, 35, 72, 4, nil, "ARTWORK")
            elseif head.key == "Deaths" then cell.note = K.text(b.pad, head.x0-20, 28, head.wide+14, 17, "", 12, "red", "RIGHT") end
            b.cells[n] = cell
        end
        b.rule = K.line(b, 0, inner-1, K.width)
        t.rows[i] = b
    end
    t.sum = K.text(t, 52, 0, 150, footTall, T("合计","Total"), 12, "muted")
    for n, head in ipairs(t.heads) do
        t.totals[n] = K.text(t, head.x0, 0, head.wide-6, footTall, "", 14, "text", "RIGHT")
    end
    v.alarms = F.sections.Overview.alarmRows(v, 0, 300)
    return v
end
-- The person's row, and how many there are. With an incomplete list a missing
-- name means unknown, not zero, and so does a death that is not confirmed.
function K.own(data, person)
    if not data.known or not person then return end
    local found, open, n = nil, nil, 0
    for _, row in ipairs(data.rows) do
        if row.person == person then
            if row.unconfirmed then open = open or row else found, n = found or row, n+1 end
        end
    end
    if not found and (open or data.partial and (data.gap or not data.pending)) then return open end
    return found, n
end
-- Everyone in any of the tables, damage dealers first: a healer who dealt no
-- damage still gets a row. The game stops naming members who left. Such a row
-- cannot be matched across tables and keeps only the figure it came with.
local function roster(s)
    local list, seen = {}, {}
    for n, c in ipairs(columns) do
        local data = s.stats[c[1]]
        for _, row in ipairs(data.known and data.rows or {}) do
            local new = n == 1 and not row.person or row.person and not seen[row.person]
            if new and #list < 6 then
                if row.person then seen[row.person] = true end
                list[#list+1] = {row=row, key=c[1]}
            end
        end
    end
    return list
end
local function heads(t, s)
    -- Symbols stand beside every column name or beside none.
    local symbol, tops = true, {}
    for _, head in ipairs(t.heads) do
        head.label = K.rate(head.key, s.stats[head.key]) or F.metric[head.key].label
        head.full = K.measure(head.label, 12)+2
        if head.full+18 > head.wide-6 then symbol = false end
    end
    for n, head in ipairs(t.heads) do
        local data = s.stats[head.key]
        local rate, span = K.rate(head.key, data), math.min(head.full, head.wide-6)
        head.glyph:SetShown(symbol)
        K.put(head.glyph, head, head.wide-6-span-18, 5, 14, 14)
        K.put(head.caption, head, head.wide-6-span, 0, span, headTall-1)
        K.say(head.caption, head.label, data.known and data.partial and (data.gap or not data.pending) and "gold" or "muted")
        tops[n] = 0
        if head.key ~= "Deaths" then
            for _, row in ipairs(data.rows) do tops[n] = math.max(tops[n], K.value(row, rate) or 0) end
        end
        local total = K.total(s, head.key)
        if head.key == "Deaths" then total = K.fallen(data)
        -- Under the name of a rate stands a rate, or nothing. Nobody made none, however long it took.
        elseif total and rate and total > 0 then total = s.duration and K.pace(total/s.duration) or nil
        elseif total then total = n > 4 and F.whole(total) or fmt(total) end
        K.say(t.totals[n], total or "—", total and total ~= "0" and "text" or "faint")
    end
    return tops
end
local function person(b, s, t, item, tops)
    local row = item.row
    -- The spells below the name and the click follow what this person mostly did.
    local hits, heals = K.own(s.stats.DamageDone, row.person), K.own(s.stats.HealingDone, row.person)
    local key, base = item.key, row
    if heals and (not hits or heals.amount > hits.amount) then key, base = "HealingDone", heals
    elseif hits then key, base = "DamageDone", hits end
    b.row, b.metric = base, key
    b.icon:Unit(row)
    local name, mine = F.displayName(s, row), row.mine and not F.db.hideNames or false
    local tag = K.measure(F.me, 12)+2
    local span = math.min(K.measure(name, 14)+2, 150-(mine and tag+4 or 0))
    K.put(b.name, b.pad, 52, 7, span, 20)
    b.name:SetText(name)
    b.me:SetShown(mine)
    if mine then K.put(b.me, b.pad, 56+span, 7, tag, 20) end
    b.tip = name
    local spells = F.metric[key].rate and F.details(s, key, base) or {}
    for n, m in ipairs(b.main) do
        local e = spells[n]
        local known = e and e.amount and base.amount > 0 or false
        m.icon:SetShown(known)
        m.share:SetShown(known)
        if known then
            m.icon:File(e.icon)
            m.share:SetText(K.percent(e.amount/math.max(base.amount, base.spellSum or 0)))
            b.tip = b.tip .. "\n" .. F.spellLabel(s, e) .. "  " .. fmt(e.amount)
        end
    end
    for n, head in ipairs(t.heads) do
        local cell, data = b.cells[n], s.stats[head.key]
        local found, count = K.own(data, row.person)
        if not row.person and head.key == item.key then found = row end
        local value
        if head.key == "Deaths" then value = count
        -- Two sources with one identity: neither is this member's figure for certain.
        elseif found and (count or 1) == 1 then value = K.value(found, K.rate(head.key, data))
        elseif count == 0 then value = 0 end
        K.say(cell.text, value and (n > 4 and F.whole(value) or K.rate(head.key, data) and K.pace(value) or fmt(value)) or "—",
            (value or 0) == 0 and "faint" or head.key == "Deaths" and "red" or "text")
        if cell.bar then
            local filled = (value or 0) > 0 and tops[n] > 0
            cell.track:SetShown(value ~= nil)
            cell.bar:SetShown(filled)
            if filled then
                local r, g, c = K.classRGB(row)
                cell.bar:SetColorTexture(r, g, c, 1)
                cell.bar:SetWidth(math.max(2, 72*math.min(1, value/tops[n])))
            end
        end
        if cell.note then
            local open = found and found.unconfirmed
            K.say(cell.note, open and T("待核实","Unconfirmed") or found and found.time and F.time(found.time) or "", open and "gold" or found and found.sacrifice and "muted" or "red")
        end
    end
end
function party.render(v, s, alarms)
    local t, list, top = v.table, roster(s), 2
    local fell = s.result == "wipe" and #s.stats.Deaths.rows > 0
    v.strip:SetShown(fell)
    if fell then top = v.strip:Set(s)+10 end
    K.put(t, v, 0, top)
    local tall = math.min(64, math.floor((K.desk-top-headTall-footTall-(#alarms > 0 and 34 or 0))/math.max(1, #list)))
    local tops = heads(t, s)
    for i, b in ipairs(t.rows) do
        b:SetShown(list[i] ~= nil)
        if list[i] then
            K.put(b, t, 0, headTall+(i-1)*tall)
            K.resize(b, K.width, tall)
            K.put(b.pad, b, 0, math.floor((tall-inner)/2))
            K.put(b.rule, b, 0, tall-1)
            person(b, s, t, list[i], tops)
        else b.row = nil end
    end
    local foot = headTall+tall*#list
    K.put(t.sum, t, 52, foot)
    for n, head in ipairs(t.heads) do K.put(t.totals[n], t, head.x0, foot) end
    v.alarms.Set(alarms, top+foot+footTall+4, true)
end
