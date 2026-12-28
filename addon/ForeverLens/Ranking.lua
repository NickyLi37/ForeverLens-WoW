-- Ranking pages: one list on the left, the selected member or enemy on the right.
local _, F = ...
if not F.active then return end
local T, K, ui, fmt = F.T, F.kit, F.ui, F.fmt
local ranking = {}
F.sections.Ranking = ranking
local top, wide, pool, spellRows = 24, 440, 20, 13
-- The card of the chosen member: what it is made of, and below that the same member elsewhere.
local side, inner, first, foot = 360, 336, 70, 430
local tones = {HealingDone="green", Absorbs="green", DamageTaken="red", AvoidableDamageTaken="red"}
-- Only output has a first and a last. A number before a hit taken would read like a grade.
local ranked = {DamageDone=true, HealingDone=true, Absorbs=true}

local function choose(b)
    if not b.row then return end
    if ui.enemyTaken and ui.selected ~= b.index then ui.enemyReturn = nil end
    ui.selected, ui.offsetR = b.index, 0
    K.remember(b.row)
    F.draw()
end

-- One part of a figure: the name over its bar, the share and the amount.
local function fit(b, tall)
    if b.tall == tall then return end
    b.tall = tall
    local big = tall > 27
    local size, left = big and 24 or 18, big and 34 or 26
    b.icon.size = size
    b.icon:Move(0, (tall-size)/2-(big and 1 or 0))
    b.wide = 228-left
    K.font(b.name, big and 13 or 12)
    K.put(b.name, b, left, big and 5 or 1, b.wide, 17)
    K.put(b.track, b, left, big and 25 or 20, b.wide, 3)
    K.put(b.bar, b, left, big and 25 or 20, 1, 3)
    for _, cell in ipairs({b.share, b.total}) do cell:SetHeight(tall) end
    for _, part in ipairs({b, b.hover}) do part:SetHeight(tall) end
end
local function part(d)
    local b = K.button(d, 12, first, inner, 27, "", nil, nil, "plain")
    b.icon = K.icon(b, 0, 4, 18)
    b.name = K.elide(K.text(b, 26, 1, 10, 17, "", 12))
    b.track = K.block(b, 26, 20, 10, 3, "text", "BORDER", .07)
    b.bar = K.block(b, 26, 20, 10, 3, "power", "ARTWORK")
    b.share = K.text(b, 232, 0, 48, 27, "", 12, "muted", "RIGHT")
    b.total = K.text(b, 284, 0, 52, 27, "", 12, "text", "RIGHT")
    b.tipSide = "ANCHOR_LEFT"
    fit(b, 27)
    return b
end
local function mark(b, active)
    K.fill(b.bg, active and "accent" or "surface")
    K.ink(b.caption, active and "onAccent" or "secondary")
end
local function bySkill(d, on)
    d.state.enemySkills, d.state.offsetR = on, 0
    F.draw()
end
-- The same member in the other tables, each figure a way to its page.
local figures = {{"DamageDone", "HealingDone"}, {"Interrupts", "Dispels"}, {"DamageTaken"}, {"AvoidableDamageTaken"}, {"Deaths"}}
local function figure(d, key, x, y, w)
    local b = K.button(d, x, y, w, 24, "", function(self)
        if self.row then K.visit(key, self.row) end
    end, nil, "plain")
    b.key = key
    b.label = K.text(b, 4, 0, w-8, 24, "", 12, "muted")
    b.value = K.flow(b, 4, 0, w-22, 24, 2, 1, "RIGHT")
    b.arrow = K.glyph(b, "next", w-14, 7, 10, "faint")
    b.tipSide = "ANCHOR_LEFT"
    return b
end
local function card(v, x, state)
    local d = K.card(v, x or K.width-side, x and 36 or 0, side, x and K.desk-36 or K.desk, "panel", "hair")
    d.state = state or ui
    d.who = K.flow(d, 12, 12, inner, 24, 2, 1)
    d.sum = K.flow(d, 12, 12, inner, 24, 6, 0, "RIGHT")
    d.column = K.text(d, 12, 44, 206, 24, "", 12, "muted")
    d.members = K.button(d, 12, 42, 104, 23, "", function() bySkill(d, false) end)
    d.skills = K.button(d, 120, 42, 92, 23, T("技能构成","Abilities"), function() bySkill(d, true) end)
    K.text(d, 220, 44, 72, 24, T("占比","Share"), 12, "muted", "RIGHT")
    K.text(d, 292, 44, 56, 24, T("总量","Total"), 12, "muted", "RIGHT")
    K.line(d, 12, 68, inner, false, "line")
    d.rows = {}
    for i = 1, spellRows do d.rows[i] = part(d) end
    d.thumb = K.thumb(d, side-9, first, 27)
    d.empty = K.text(d, 12, first+4, inner, 24, "", 12, "muted")
    d.answer = K.answer(d, 12, inner)
    if not x then
        d.rest = K.frame("Frame", d, 0, foot-24*#figures-4, side, 24*#figures+4)
        K.line(d.rest, 12, 0, inner)
        d.figures = {}
        for line, keys in ipairs(figures) do
            for i, key in ipairs(keys) do
                local w = #keys > 1 and (inner-16)/2+8 or inner+8
                d.figures[key] = figure(d.rest, key, 8+(i-1)*(w+8), 4+(line-1)*24, w)
            end
        end
    end
    K.wheel(d, function(delta)
        local target = K.clamp(d.state.offsetR+delta*2, d.visible or spellRows, d.total or 0)
        if target == d.state.offsetR then return end
        d.state.offsetR = target
        F.draw()
    end)
    return d
end
-- Keep the selected NPC as the direction changes. A name-only view can
-- never identify one of two different NPC types that share the same name.
local function mode(v, taken, split)
    local old = v.selectedEnemy
    -- Incoming damage collapses all spawns of the same name. Return
    -- to the exact selection unless a different attacker was chosen.
    local back = ui.enemyReturn
    ui.enemyReturn = nil
    if taken and old then
        ui.enemyReturn = {snapshot=F.current, person=old.person, split=ui.enemySplit}
    elseif ui.enemyTaken and back and back.snapshot == F.current then
        split, old = back.split, back
    end
    local rows = F.enemyView(F.current, taken, split).rows
    local match
    if old then
        for _, row in ipairs(rows) do
            if row.person == old.person or row.person == old.group then match = row; break end
            if row.group == old.person then match = match or row
            elseif row.name == old.name and not row.unknown and not old.unknown and (taken or not old.npc) then
                if match then match = nil; break end
                match = row
            end
        end
    end
    ui.enemyTaken, ui.enemySplit = taken, split
    ui.offset, ui.offsetR, ui.selected, ui.revealing = 0, 0, 1, true
    K.remember(match)
    F.draw()
end
local function viewEnemies()
    local taken = K.metricKey() == "DamageTaken"
    F.resetPages()
    F.tab, ui.enemyTaken = "EnemyDamageTaken", taken
    F.draw()
end
function ranking.create(parent)
    local v = K.frame("Frame", parent, 0, 0, K.width, K.desk)
    v.heading = K.text(v, 22, 0, 260, 22, "", 12, "faint")
    v.share = K.text(v, 286, 0, 50, 22, T("占比","Share"), 12, "faint", "RIGHT")
    v.total = K.text(v, 336, 0, 54, 22, T("总量","Total"), 12, "faint", "RIGHT")
    v.per = K.text(v, 390, 0, 46, 22, "", 12, "faint", "RIGHT")
    v.openEnemies = K.link(v, 135, 0, 22, T("按敌人查看","View by enemy"), viewEnemies)
    v.importEnemy = K.link(v, 234, 30, 22, T("桌面导入","Import"), function() F.show("enemyImport") end,
        T("导入桌面端复制的敌人双向伤害明细。","View both directions for an enemy copied from desktop."))
    v.toEnemy = K.button(v, 0, 0, 136, 26, T("团队 → 敌人","Team → Enemies"), function()
        if ui.enemyTaken then mode(v, false, false) end
    end)
    v.toTeam = K.button(v, 142, 0, 136, 26, T("敌人 → 团队","Enemies → Team"), function()
        if not ui.enemyTaken then mode(v, true, false) end
    end)
    v.split = K.button(v, 284, 0, 156, 26, "", function()
        if v.canSplit then mode(v, false, not ui.enemySplit) end
    end)
    v.rows = {}
    for i = 1, pool do
        v.rows[i] = K.memberRow(v, 0, top+(i-1)*20, wide, 20, {{290, 46, "secondary"}, {340, 50}, {394, 42}}, choose)
    end
    v.visible = pool
    v.thumb = K.thumb(v, 446, top, pool*20)
    v.empty = K.text(v, 0, 0, wide, 22, "", 12, "muted")
    K.wheel(v, function(delta)
        local target = K.clamp(ui.offset+delta*3, v.visible, v.count or 0)
        if target == ui.offset then return end
        ui.offset = target
        F.draw()
    end)
    v.detail = card(v)
    return v
end

-- Without a rate the other columns stand at the right edge and the bars get its room.
local function columns(v, rate, y)
    local shift = rate and 0 or 46
    v.per:SetText(rate or "")
    if v.shift == shift and v.columnY == y then return end
    v.shift, v.columnY = shift, y
    K.put(v.heading, v, 22, y, y > 0 and 208 or 108, 22)
    K.put(v.share, v, 286+shift, y)
    K.put(v.total, v, 336+shift, y)
    K.put(v.empty, v, 0, y > 0 and y+top or y)
    for _, b in ipairs(v.rows) do
        K.put(b.cells[1], b, 290+shift, 0)
        K.put(b.cells[2], b, 340+shift, 0)
        b.edge, b.tall = 290+shift, nil
    end
end
-- A death: when and to what. A certain one comes before one that may be feigned.
local function fallen(s, row)
    local death, count = K.own(s.stats.Deaths, row.person)
    if not death then return nil, {{{count and "0" or "—", "faint"}}} end
    local open, hit = death.unconfirmed, death.lastHit
    local when = {F.time(death.time) .. (open and T(" 待核实"," Unconfirmed") or ""), open and "gold" or "red", gap=8}
    if open or not hit then return death, {{when}} end
    return death, {{{icon=hit.icon}, {hit.name, "secondary", gap=5, cut=true}, when}}
end
local function amount(s, key, row, current)
    local data = s.stats[key]
    local rate = K.rate(key, data)
    -- The same reading as in the table of a small group: 0 is known, a dash is not.
    local found, count = K.own(data, row.person)
    -- Two sources with one identity: neither is this member's figure for certain.
    if (count or 0) > 1 then found, count = nil, nil end
    if current then found, count = row, 1 end
    local value = found and K.value(found, rate) or count == 0 and 0 or nil
    local text = rate and K.pace(value) or (key == "Interrupts" or key == "Dispels") and value and F.whole(value) or fmt(value)
    local parts = {{text, (value or 0) > 0 and "text" or "faint", gap=8}}
    -- What it was that could have been avoided.
    local entry = key == "AvoidableDamageTaken" and found and not found.conflictingSpells and F.details(s, key, found)[1]
    if entry then parts = {{icon=entry.icon}, {entry.name, "secondary", gap=5, cut=true}, parts[1]} end
    return found and (value or 0) > 0 and found or nil, {parts}, rate
end
local function elsewhere(d, s, key, row)
    if d.rest then d.rest:SetShown(not row.enemy) end
    if row.enemy then return d:GetHeight()-12 end
    for target, b in pairs(d.figures) do
        local current, found, groups, rate = key == target, nil, nil, nil
        if target == "Deaths" then found, groups = fallen(s, row)
        else found, groups, rate = amount(s, target, row, current) end
        b.row = not current and found or nil
        b:SetEnabled(b.row ~= nil)
        if not b.row then K.leave(b) end
        b.arrow:SetShown(b.row ~= nil)
        local label = rate or F.metric[target].label
        local span = K.measure(label, 12)+2
        b.label:SetText(label)
        b.label:SetWidth(span)
        b.value:Set(groups, b:GetWidth()-30-span)
    end
    return foot-24*#figures-12
end
local function detail(d, s, key, row, total, rate)
    d:SetShown(row ~= nil)
    if not row then return end
    local share = total and total > 0 and string.format("%.1f%%", 100*row.amount/total)
    local sum = {}
    if share then sum[#sum+1] = {{share, "muted"}, drop=1} end
    if rate then sum[#sum+1] = {{fmt(row.amount), "muted"}, drop=2} end
    sum[#sum+1] = rate and {{rate, "faint"}, {K.pace(row.rate), "text", 16, gap=5}} or {{fmt(row.amount), "text", 16}}
    local who = {{unit=row, size=22}, {F.displayName(s, row), nil, 16, class=row, gap=8, cut=true}}
    if row.enemy then who[2].class, who[2][2] = nil, "text" end
    if d.state ~= ui then who = {{row.name, d.state.enemyTaken and "red" or "gold", 16, cut=true}} end
    if row.mine and not F.db.hideNames then who[3] = {F.me, "gold", gap=6} end
    -- The name keeps at least half of the line.
    local used = d.sum:Set(sum, math.max(inner/2, inner-K.span({who})-12))
    d.who:Set({who}, inner-used-12)
    local boss = d.state == ui and row.enemy and row.name == s.name and F.bossFor(s)
    if boss then d.who.icons[1]:Face(boss) end

    local list, conflict, both, people
    if row.enemy then
        local part
        part, people, both = F.enemyParts(s, row, d.state.enemySkills)
        list, conflict = part.rows, part.conflict
    else list, conflict = F.details(s, key, row), row.conflictingSpells end
    local bottom = elsewhere(d, s, key, row)
    bottom = d.answer:Set(s, key == "AvoidableDamageTaken" and F.advice(s, list[1] and list[1].spell) or nil, false, bottom)
    local members = d.state.enemyTaken and T("承伤成员","Players hit") or T("输出成员","Attackers")
    local kind = people and members or T("技能","Ability")
    if row.partial or conflict then kind = kind .. "  ·  " .. T("部分数据","Partial") end
    d.column:SetText(#list > 0 and kind or "")
    d.column:SetShown(not both)
    d.members:SetShown(both or false)
    d.skills:SetShown(both or false)
    if both then
        d.members.caption:SetText(members)
        mark(d.members, people)
        mark(d.skills, not people)
    end
    -- What the listed spells leave open gets a line of its own, so the shares add up.
    if row.spellSubtotal then
        local shown = {}
        for i, e in ipairs(list) do shown[i] = e end
        shown[#shown+1] = {name=T("其他","Other"), amount=row.amount-row.spellSubtotal, rest=true}
        list = shown
    end
    local tall = #list <= 5 and #list*36 <= bottom-first and 36 or 27
    local visible = math.min(spellRows, math.floor((bottom-first)/tall))
    d.visible, d.total = visible, #list
    d.state.offsetR = K.clamp(d.state.offsetR, visible, #list)
    for i, b in ipairs(d.rows) do
        local e = i <= visible and list[d.state.offsetR+i] or nil
        b:SetShown(e ~= nil)
        if e then
            K.put(b, d, 12, first+(i-1)*tall)
            fit(b, tall)
            b.icon:SetShown(not e.rest)
            if e.contributor then b.icon:Unit(e) elseif not e.rest then b.icon:File(e.icon) end
            K.say(b.name, F.spellLabel(s, e), e.rest and "muted" or "text")
            local measured = not conflict and row.amount > 0 and e.amount and e.amount > 0 or false
            b.track:SetShown(measured)
            b.bar:SetShown(measured)
            if measured then
                K.fill(b.bar, e.rest and "line" or row.enemy and d.state.enemyTaken and "red" or tones[key] or "power")
                b.bar:SetWidth(math.max(1, b.wide*math.min(1, e.amount/row.amount)))
            end
            b.share:SetText(measured and string.format("%.1f%%", e.amount/row.amount*100) or "")
            b.total:SetText(fmt(e.amount))
            b.tip = F.spellLabel(s, e) .. (e.spell and "  #" .. e.spell or "") .. "\n" .. F.whole(e.amount)
        end
    end
    d.thumb.h = visible*tall
    K.slide(d.thumb, d.state.offsetR, visible, #list)
    d.empty:SetText(#list > 0 and "" or (F.locked() and T("脱战后更新","Updates after combat") or T("无明细","No details")))
end
-- Desktop imports have their own scroll and dimension in each column.
function K.enemyCard(parent, x, taken)
    local d = card(parent, x, {offsetR=0, enemyTaken=taken})
    function d:Report(snapshot, row)
        if self.snapshot ~= snapshot then
            self.snapshot, self.state.offsetR, self.state.enemySkills = snapshot, 0, false
        end
        detail(self, snapshot, "EnemyDamageTaken", row)
    end
    return d
end
function ranking.render(v, s)
    local key = K.metricKey()
    local meta, data = F.metric[key], s.stats[key]
    local enemies = key == "EnemyDamageTaken"
    local shift = enemies and 30 or 0
    v.openEnemies:SetShown(key == "DamageDone" or key == "DamageTaken")
    v.importEnemy:SetShown(enemies)
    v.toEnemy:SetShown(enemies)
    v.toTeam:SetShown(enemies)
    v.split:SetShown(enemies)
    if enemies then
        if ui.enemyTaken == nil then ui.enemyTaken = #data.rows == 0 and #s.stats.DamageTaken.rows > 0 end
        data = F.enemyView(s, ui.enemyTaken, ui.enemySplit)
        mark(v.toEnemy, not ui.enemyTaken)
        mark(v.toTeam, ui.enemyTaken)
        v.canSplit = data.canSplit
        v.split.caption:SetText(ui.enemyTaken and T("同名合计","By name")
            or not v.canSplit and T("仅同类合计","Client totals")
            or ui.enemySplit and T("合并同类","Group by type") or T("逐只查看","Separate spawns"))
        v.split.tip = ui.enemyTaken and T("游戏统计只返回攻击者名称，同名怪物会合并显示。","The game only identifies attackers by name. Enemies sharing a name are combined.")
            or not v.canSplit and T("游戏统计未区分同种怪物的单只数据。","The game did not distinguish individual spawns.")
            or T("编号仅用于区分同种怪物，不代表刷怪先后。","Numbers distinguish spawns, not their order of appearance.")
        v.split:SetAlpha(v.canSplit and 1 or .8)
        K.ink(v.split.caption, v.canSplit and "accent" or "muted")
    end
    local rows, room = data.rows, K.desk-top-shift
    local tall = K.pitch(#rows, room)
    local visible = math.min(pool, math.floor(room/tall))
    v.visible, v.count = visible, #rows
    v.thumb.y, v.thumb.h = top+shift, room
    if #rows > 0 then K.restore(rows) end
    K.reveal(visible, #rows)
    local label = enemies and ui.enemyTaken and T("团队承伤","Team damage taken") or meta.label
    local total, rate = K.total(s, enemies and ui.enemyTaken and "DamageTaken" or key), K.rate(key, data)
    v.selectedEnemy = enemies and rows[ui.selected] or nil
    if enemies then
        v.heading:SetText(label .. (total and "  ·  " .. fmt(total) or data.partial and "  ·  " .. T("部分数据","Partial") or ""))
    else v.heading:SetText(T("成员","Member")) end
    columns(v, rate, shift)
    for _, label in ipairs({v.heading, v.share, v.total, v.per}) do label:SetShown(#rows > 0) end
    local most, names = 0, K.nameRoom(s, rows, tall >= 30 and 13 or 12)
    for _, row in ipairs(rows) do most = math.max(most, K.value(row, rate) or 0) end
    local boss = key == "EnemyDamageTaken" and F.bossFor(s)
    for i, b in ipairs(v.rows) do
        local n = ui.offset+i
        local row = i <= visible and rows[n] or nil
        b.row, b.index = row, n
        b:SetShown(row ~= nil)
        if row then
            K.put(b, v, 0, top+shift+(i-1)*tall)
            b:Fit(tall, names)
            K.paintMember(b, s, row, ranked[key] and n, K.value(row, rate), most, n == ui.selected)
            if boss and row.name == s.name then b.icon:Face(boss) end
            b.cells[1]:SetText(total and total > 0 and string.format("%.1f%%", 100*row.amount/total) or "—")
            b.cells[2]:SetText(fmt(row.amount))
            b.cells[3]:SetText(rate and K.pace(row.rate) or "")
            b.tip = F.displayName(s, row) .. (row.npc and "  NPC "..row.npc or "") .. "\n" .. label .. "  " .. F.whole(row.amount)
            if row.unknown then b.tip = b.tip.."\n"..T("游戏统计未标明明确的攻击者来源。","The game did not identify a reliable attacker.") end
        end
    end
    K.slide(v.thumb, ui.offset, visible, #rows)
    v.empty:SetText(#rows > 0 and "" or enemies and ui.enemyTaken and K.nothing(data) or enemies
        and T("游戏未提供这场的怪物承伤。","No enemy damage data for this fight.") or K.nothing(data))
    detail(v.detail, s, key, rows[ui.selected], total, rate)
end
