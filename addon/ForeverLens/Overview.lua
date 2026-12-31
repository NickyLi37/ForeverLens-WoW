-- The overview answers the first questions after a pull on one screen. After a failed pull the
-- order of the deaths leads and the rankings step back. After a kill the rankings lead. A party
-- of up to six has one table with everything (Party.lua).
local _, F = ...
if not F.active then return end
local T, K, ui, fmt = F.T, F.kit, F.ui, F.fmt
local overview = {}
F.sections.Overview = overview
local gap, column = 12, 236

local function list(v, x, w, count, cols, key, visit)
    visit = visit or K.visit
    local c = {v=v, x=x, w=w, key=key, rows={}}
    c.head = K.heading(v, x, 0, w, key, function() visit(key) end)
    for i = 1, count do
        c.rows[i] = K.memberRow(v, x, 0, w, 20, cols, function(b) visit(key, b.row) end)
    end
    c.note = K.text(v, x+20, 0, w-26, 20, "", 12, "faint", "LEFT", true)
    c.more = K.more(v, x+28, 0, function() visit(key) end)
    c.more:Hide()
    return c
end
-- The team's total, and what it makes per second under the name of that rate.
local function figures(s, key, whole)
    local total, rate = K.total(s, key), F.metric[key].rate
    if not total then return {{{"—", "muted"}}} end
    if not rate then return {{{whole and F.whole(total) or fmt(total), "muted"}}} end
    if not s.duration then return {{{fmt(total), "text"}}} end
    return {{{fmt(total), "muted", drop=2}, {rate, "faint", drop=1, gap=12}, {K.pace(total/s.duration), "text", gap=4}}}
end
-- Every list says why it is empty when the game did not say it. Returns where the next one begins.
local function begin(c, y, title, parts, note)
    c.head:Show()
    K.put(c.head, c.v, c.x, y)
    c.head:Set(title, parts)
    local tall = 0
    if note ~= "" then
        tall = math.max(20, K.fit(c.note, note, c.w-26, 12)+2)
        K.put(c.note, c.v, c.x+20, y+24, c.w-26, tall)
    end
    c.note:SetText(note)
    return y+24, tall
end
local function rest(c, y, shown, total)
    c.more:SetShown(shown < total)
    if shown >= total then return y end
    c.more:Say(string.format(T("全部 %d 人","All %d"), total), c.w-34)
    K.put(c.more, c.v, c.x+28, y)
    return y+24
end
local function members(c, s, y, shown, offset, ranked)
    local data = s.stats[c.key]
    local rows, rate = data.rows, K.rate(c.key, data)
    local whole = c.key == "Interrupts" or c.key == "Dispels"
    local top, names = 0, K.nameRoom(s, rows)
    for _, row in ipairs(rows) do top = math.max(top, K.value(row, rate) or 0) end
    -- A bar of a few units says nothing. Names that leave no more than that have its room as well.
    local bars = not c.brief or names <= c.rows[1].edge-56-24
    local at, tall = begin(c, y, F.metric[c.key].label, figures(s, c.key, whole), #rows > 0 and "" or K.nothing(data, true))
    for i, b in ipairs(c.rows) do
        local n = offset+i
        local row = i <= shown and rows[n] or nil
        b.row = row
        b:SetShown(row ~= nil)
        if row then
            K.put(b, c.v, c.x, at+(i-1)*20)
            if whole then b:Count(top, 12) end
            b:Fit(20, names)
            K.paintMember(b, s, row, ranked and n, bars and K.value(row, rate) or nil, top)
            b.cells[1]:SetText(whole and F.whole(row.amount) or c.brief and rate and K.pace(row.rate) or fmt(row.amount))
            if b.cells[2] then b.cells[2]:SetText(rate and K.pace(row.rate) or "") end
            b.tip = F.displayName(s, row) .. "\n" .. F.metric[c.key].label .. "  " .. F.whole(row.amount)
        end
    end
    return at+(tall > 0 and tall or 20*math.min(shown, #rows))
end
-- The healers and, below them, the way to all of them. One more row is no taller than the line that
-- would only say that there is one more.
local function healed(v, s, y, shown)
    local total = #s.stats.HealingDone.rows
    if total == shown+1 then shown = total end
    return rest(v.healing, members(v.healing, s, y, shown, 0, true), shown, total)
end
-- A short list of bosses leaves room for a look at the selected attempt.
-- Reuse the report's privacy, ranking, totals and per-second calculations.
function overview.preview(parent, w, visit)
    local v = K.frame("Frame", parent, 0, 0, w, 1)
    v.rule = K.line(v, 0, 0, w)
    for _, key in ipairs({"DamageDone", "HealingDone"}) do
        v[key] = list(v, 0, w, 5, {{w-122, 62, "muted"}, {w-52, 46}}, key, visit)
    end
    return v
end
function overview.previewHeight(v, s, room)
    local rows = {}
    for _, key in ipairs({"DamageDone", "HealingDone"}) do
        local c, data = v[key], s.stats[key]
        if data.known and #data.rows > 0 and (K.total(s, key) or 0) > 0 then rows[#rows+1] = c end
        c.head:Hide()
        c.note:SetText("")
        for _, b in ipairs(c.rows) do b:Hide() end
    end
    local n = math.min(#rows, math.floor(room/96))
    if n == 0 then return 0 end
    local count, y = math.min(5, math.floor((room/n-36)/20)), 10
    for i = 1, n do y = members(rows[i], s, y, count, 0, true)+12 end
    return y-2
end
-- Where the damage went: the three enemies that took most of it, with their share.
local function enemies(c, s, y)
    local data, total = F.enemyView(s), K.total(s, "EnemyDamageTaken")
    local rows = data.rows
    local at, tall = begin(c, y, F.metric.EnemyDamageTaken.label, {{{total and fmt(total) or "—", "muted"}}},
        #rows > 0 and "" or T("游戏未提供这场的怪物承伤。","No enemy damage data for this fight."))
    local boss = F.bossFor(s)
    for i, b in ipairs(c.rows) do
        local row = rows[i]
        b.row = row
        b:SetShown(row ~= nil)
        if row then
            K.put(b, c.v, c.x, at+(i-1)*20)
            K.paintFact(b, s, row, fmt(row.amount), total and K.percent(row.amount/total) or "")
            if boss and row.name == s.name then b.icon:Face(boss) end
            b.tip = F.displayName(s, row) .. "\n" .. F.metric.EnemyDamageTaken.label .. "  " .. F.whole(row.amount)
        end
    end
    return at+(tall > 0 and tall or 20*math.min(#c.rows, #rows))
end
-- What could have been avoided, by ability: how many it hit and for how much. Nobody is named here.
local function avoidable(c, s, y, shown, abilities)
    local data = s.stats.AvoidableDamageTaken
    local at, tall = begin(c, y, F.metric.AvoidableDamageTaken.label, figures(s, c.key),
        #abilities > 0 and "" or #data.rows > 0 and T("无明细","No details") or K.nothing(data, true))
    for i, b in ipairs(c.rows) do
        local e = i <= shown and abilities[i] or nil
        b:SetShown(e ~= nil)
        if e then
            local amount, name, people = e.amount, e.name, e.people
            -- The last line takes in everything that has no line of its own. A single line names the worst.
            if i == shown and shown > 1 and #abilities > shown then
                name, people = T("其他","Other"), nil
                for n = i+1, #abilities do amount = amount+abilities[n].amount end
            end
            K.put(b, c.v, c.x, at+(i-1)*20)
            K.paintFact(b, s, {name=name, icon=e.icon, enemy=true}, people and string.format(T("%d 人","%d hit"), people) or "", fmt(amount))
            b.icon:SetShown(e.icon ~= nil and name == e.name)
            b.tip = name .. "\n" .. F.metric.AvoidableDamageTaken.label .. "  " .. F.whole(amount)
        end
    end
    return at+(tall > 0 and tall or 20*math.min(shown, #abilities))
end
-- Shares out the rows a column has room for: every list its least, then more from the first on.
local function share(room, lists)
    for _, l in ipairs(lists) do
        l.rows, l.tall = math.min(l[1], l[2]), l.tall or 20
        room = room-l.rows*l.tall
    end
    for _, l in ipairs(lists) do
        local more = math.max(0, math.min(l[2]-l.rows, math.floor(room/l.tall)))
        l.rows, room = l.rows+more, room-more*l.tall
    end
end
-- A key cast that got through, or a debuff nobody removed. Shown only when the numbers prove it.
local function alarmRows(v, x, w)
    local set = {}
    for i = 1, 2 do
        local b = K.button(v, x, 0, w, 24, "", function() K.jump("Actions") end, nil, "plain")
        b.plate = K.plate(b, 0, 0, w, 24, 4)
        b.plate:Paint("gold", "gold", .1, .28)
        b.icon = K.icon(b, 22, 4, 16)
        b.line = K.flow(b, 44, 0, w-52, 24, 1, 0)
        b.note = K.flow(b, 44, 0, w-52, 24, 1, 0, "RIGHT")
        b.tipSide = "ANCHOR_LEFT"
        set[i] = b
    end
    -- One below the other in a column, side by side under the table of a party.
    function set.Set(alarms, y, beside)
        for i, b in ipairs(set) do
            local alarm = alarms[i]
            b:SetShown(alarm ~= nil)
            if alarm then
                K.put(b, v, beside and x+(i-1)*(w+gap) or x, y)
                b.icon:File(alarm.icon)
                local used = b.note:Set({{{alarm.note, "secondary"}}})
                b.line:Set({{{alarm.name, "gold", cut=true}}}, w-60-used)
                b.tip = alarm.name .. "  ·  " .. alarm.note .. "\n" .. alarm.advice
                y = beside and y or y+28
            end
        end
        return y
    end
    return set
end
overview.alarmRows = alarmRows

-- After a failed pull: what happened, who fell in which order, and small rankings beside it.
local wipe = {}
-- The order of the deaths, and two narrower columns beside it. A member's total is in the tooltip
-- there: beside a name of a real player it leaves no room for either.
local orderWide, falls, narrow = 340, 9, 219
local middle, right = orderWide+21, K.width-narrow
local function ranked(c, x, count, key)
    local l = list(c, x, narrow, count, {{narrow-44, 38}}, key)
    l.brief = true
    return l
end
function wipe.create(parent)
    local v = K.frame("Frame", parent, 0, 0, K.width, K.desk)
    v.strip = K.strip(v, K.width)
    v.cols = K.frame("Frame", v, 0, 80, K.width, K.desk-80)
    local c = v.cols
    v.head = K.heading(c, 0, 0, orderWide, "Deaths", function() K.jump("Deaths") end, 14, 14)
    v.lane = K.lane(c, 14, 24, orderWide-28)
    local hit, before = T("最后一击","Last hit"), T("受击前生命","HP before")
    local from, edge = 196, orderWide-16
    local span = K.measure(before, 12)+4
    local free = edge-from
    v.before = K.text(c, edge+2-span, 48, span, 20, before, 12, "faint", "RIGHT")
    -- An icon and a name say what a hit is. The percentage needs its word more.
    if K.measure(hit, 12)+2 <= free-span then K.text(c, from+2, 48, free-span, 20, hit, 12, "faint") end
    v.roll = K.roll(c, 0, orderWide, 28, falls, {time=12, unit=54, name=76, hit=from, share=edge}, function(b) K.jump("Deaths", b.row) end)
    v.more = K.more(c, 56, 0, function() K.jump("Deaths") end)
    v.rules = {K.line(c, orderWide+10, 0, K.desk-80, true), K.line(c, right-11, 0, K.desk-80, true)}
    v.damage = ranked(c, middle, falls, "DamageDone")
    v.enemies = list(c, middle, narrow, 3, {{narrow-96, 46, "muted"}, {narrow-44, 38}}, "EnemyDamageTaken")
    v.mine = K.mine(c, right, narrow, 20)
    v.healing = ranked(c, right, 9, "HealingDone")
    v.avoid = list(c, right, narrow, 4, {{narrow-96, 38, "muted"}, {narrow-52, 46}}, "AvoidableDamageTaken")
    v.alarms = alarmRows(c, right, narrow)
    v.tallies = {}
    for i, key in ipairs({"Interrupts", "Dispels"}) do
        local head = K.heading(c, right, 0, narrow, key, function() K.jump("Actions") end)
        head.line = K.flow(head, 0, 0, 10, 24, 14, 0)
        head.key = key
        v.tallies[i] = head
    end
    return v
end
-- The first cluster is always in the window. Whoever fell before it is above, as far as there is room.
local function window(rows, group, room)
    if #group == 0 then return 0 end
    local first, last = 0, 0
    for i, row in ipairs(rows) do
        if row == group[1] then first = i elseif row == group[#group] then last = i end
    end
    return K.clamp(math.min(first-1, math.max(0, last-room)), room, #rows)
end
local function order(v, s)
    local rows, group = s.stats.Deaths.rows, s.review.group
    v.head:Set(T("阵亡顺序","Order of deaths"), K.toll(s))
    v.lane:Set(s)
    -- One more row is as tall as the line that would only say that there is one more.
    local shown, known = #rows <= falls and #rows or falls-1, false
    local y = v.roll:Set(s, 68, window(rows, group, shown), shown, function(b) known = known or b.share:GetText() ~= "" end)
    v.before:SetShown(known)
    v.more:SetShown(#rows > shown)
    v.more:Say(string.format(T("还有 %d 条","%d more"), #rows-shown), orderWide-70)
    K.put(v.more, v.cols, 56, y+2)
end
-- Who did it, on one line. Names that find no room are counted. The last one left may be cut, but
-- a name of two letters says nothing: then only the total stands there.
local function tally(v, head, s, y)
    local data = s.stats[head.key]
    local total = K.total(s, head.key)
    K.put(head, v.cols, right, y)
    head:Set(F.metric[head.key].label, {{{total and F.whole(total) or data.known and "—" or T("无数据","No data"), "muted"}}})
    local room, groups = narrow-6-head.after-(head.figures.total+10), {}
    for n = math.min(4, #data.rows), 1, -1 do
        groups = {}
        for i = 1, n do
            local row = data.rows[i]
            groups[i] = {{F.displayName(s, row), class=row, cut=n == 1}, {F.whole(row.amount), "secondary", gap=5}}
        end
        if n < #data.rows then groups[n+1] = {{"+" .. #data.rows-n, "faint"}} end
        local spare = n == 1 and math.max(0, K.measure(groups[1][1][1], 12)-36) or 0
        if K.span(groups)-spare <= room then break end
        groups = {}
    end
    head.line.x = head.after
    head.line:Set(groups, room)
end
function wipe.render(v, s, alarms)
    local top = v.strip:Set(s)+gap
    K.put(v.cols, v, 0, top)
    v.cols:SetHeight(K.desk-top)
    for _, line in ipairs(v.rules) do line:SetHeight(K.desk-top) end
    order(v, s)
    local damage = s.stats.DamageDone.rows
    local shown = #damage <= falls and #damage or falls-1
    local y = members(v.damage, s, 0, shown, 0, true)
    y = rest(v.damage, y, shown, #damage)
    enemies(v.enemies, s, y+gap)
    -- The player's own lines come first. The healers give way to them, never the way to all of them.
    local at = v.mine:Set(s, 0)
    if at > 0 then at = at+gap end
    local healers, abilities = #s.stats.HealingDone.rows, F.hazards(s)
    -- An empty list may need the line that says why.
    local fixed = at+4*24+2*gap+24+28*#alarms+(#abilities == 0 and 20 or 0)+(healers == 0 and 20 or 0)
    local room = math.floor((K.desk-top-fixed)/20)
    local avoid = math.min(#abilities, room >= 5 and 2 or 1)
    local healing = math.min(healers, 8, math.max(0, room-avoid))
    avoid = math.min(#abilities, 4, math.max(avoid, room-healing))
    y = healed(v, s, at, healing)
    y = avoidable(v.avoid, s, y+gap, avoid, abilities)
    y = v.alarms.Set(alarms, y+gap)
    for _, head in ipairs(v.tallies) do
        tally(v, head, s, y)
        y = y+24
    end
end

-- After a kill, or a fight without a known result: the whole roster, and beside it everything else.
local kill = {}
local damageRows = 20
function kill.create(parent)
    local v = K.frame("Frame", parent, 0, 2, K.width, K.desk-2)
    v.damage = list(v, 0, 296, damageRows, {{200, 46, "muted"}, {252, 38}}, "DamageDone")
    v.thumb = K.thumb(v, 297, 24, damageRows*20)
    v.rules = {K.line(v, 306, 0, K.desk-2, true), K.line(v, 563, 0, K.desk-2, true)}
    v.healing = list(v, 317, column, 15, {{140, 46, "muted"}, {192, 38}}, "HealingDone")
    v.absorbs = list(v, 317, column, 6, {{184, 46}}, "Absorbs")
    v.enemies = list(v, 317, column, 3, {{140, 46, "muted"}, {192, 38}}, "EnemyDamageTaken")
    local x, w = 574, 246
    v.head = K.heading(v, x, 0, w, "Deaths", function() K.jump("Deaths") end)
    v.lane = K.lane(v, x+20, 24, w-26)
    v.falls = {}
    for i = 1, 6 do
        v.falls[i] = K.deathRow(v, x, 0, w, 28, {time=20, unit=61, name=84}, function(b) K.jump("Deaths", b.row) end)
    end
    v.more = K.more(v, x+61, 0, function() K.jump("Deaths") end)
    v.none = K.text(v, x+20, 24, w-26, 20, "", 12, "faint")
    v.avoid = list(v, x, w, 4, {{150, 38, "muted"}, {194, 46}}, "AvoidableDamageTaken")
    v.alarms = alarmRows(v, x, w)
    v.interrupts = list(v, x, w, 6, {{214, 26}}, "Interrupts")
    v.dispels = list(v, x, w, 6, {{214, 26}}, "Dispels")
    K.wheel(v, function(delta)
        local target = K.clamp((ui.overviewOffset or 0)+delta*3, damageRows, #K.rows(F.current, "DamageDone"))
        if target == ui.overviewOffset then return end
        ui.overviewOffset = target
        F.draw()
    end)
    return v
end
local function deaths(v, s, shown)
    local data = s.stats.Deaths
    local rows, y = data.rows, 24
    v.head:Set(F.metric.Deaths.label, K.toll(s))
    if v.lane:Set(s) then y = 48 end
    for i, b in ipairs(v.falls) do
        local row = i <= shown and rows[i] or nil
        b.row = row
        b:SetShown(row ~= nil)
        if row then
            K.put(b, v, 574, y)
            K.paintDeath(b, s, row, true)
            y = y+28
        end
    end
    v.more:SetShown(#rows > shown)
    if #rows > shown then
        v.more:Say(string.format(T("还有 %d 条","%d more"), #rows-shown), 170)
        K.put(v.more, v, 635, y)
        y = y+24
    end
    local note = #rows > 0 and "" or K.nothing(data, true)
    v.none:SetText(note)
    return note ~= "" and y+20 or y
end
function kill.render(v, s, alarms)
    local tall = K.desk-2
    local rows = s.stats.DamageDone.rows
    ui.overviewOffset = K.clamp(ui.overviewOffset, damageRows, #rows)
    members(v.damage, s, 0, damageRows, ui.overviewOffset, true)
    K.slide(v.thumb, ui.overviewOffset, damageRows, #rows)

    local shields, foes = s.stats.Absorbs, #F.enemyView(s).rows
    local healing, absorbs = {4, math.min(14, #s.stats.HealingDone.rows)}, {2, math.min(6, #shields.rows)}
    -- Who absorbed nothing needs no heading that says so.
    local shielded = #shields.rows > 0
    local fixed = 24+gap+24+20*math.max(2, math.min(3, foes))+24+(shielded and gap+24 or 0)
    share(tall-fixed, {healing, absorbs})
    local y = healed(v, s, 0, healing.rows)+gap
    if shielded then
        y = members(v.absorbs, s, y, absorbs.rows, 0, true)+gap
    else
        v.absorbs.head:Hide()
        v.absorbs.note:SetText("")
        for _, b in ipairs(v.absorbs.rows) do b:Hide() end
    end
    enemies(v.enemies, s, y)

    local fallen, abilities = #s.stats.Deaths.rows, F.hazards(s)
    local dead, avoid = {2, math.min(6, fallen), tall=28}, {1, math.min(4, #abilities)}
    local stops, cures = {2, math.min(6, #s.stats.Interrupts.rows)}, {2, math.min(6, #s.stats.Dispels.rows)}
    fixed = 4*24+3*gap+28*#alarms+(fallen > 0 and 24+24 or 20)
    for _, l in ipairs({avoid, stops, cures}) do if l[2] == 0 then fixed = fixed+20 end end
    share(tall-fixed, {dead, avoid, stops, cures})
    y = deaths(v, s, dead.rows)
    y = avoidable(v.avoid, s, y+gap, avoid.rows, abilities)
    y = v.alarms.Set(alarms, y+gap)
    y = members(v.interrupts, s, y, stops.rows, 0)
    members(v.dispels, s, y+gap, cures.rows, 0)
end

local layouts = {wipe=wipe, kill=kill, party=F.party}
function overview.create(parent)
    local v = K.frame("Frame", parent, 0, 0, K.width, K.desk)
    v.layouts = {}
    return v
end
function overview.render(v, s)
    local damage = #s.stats.DamageDone.rows
    local small = (s.people or 0) > 0 and s.people <= 6 and damage > 0 and damage <= 6
    local which = small and "party" or s.result == "wipe" and #s.stats.Deaths.rows > 0 and "wipe" or "kill"
    for name, frame in pairs(v.layouts) do frame:SetShown(name == which) end
    if not v.layouts[which] then v.layouts[which] = layouts[which].create(v) end
    v.which = which
    layouts[which].render(v.layouts[which], s, F.alarms(s))
end
