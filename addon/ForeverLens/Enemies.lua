-- Derived views of a single post-combat snapshot. Never write the grouping
-- back to the meter rows or join fights by name, position or time.
local _, F = ...
if not F.active then return end
local T = F.T
local function rank(a, b)
    if a.amount == b.amount then return a.order < b.order end
    return a.amount > b.amount
end
local function enemy(name, key, icon, index)
    return {name=name, person=key, enemy=true, icon=icon or 132337, amount=0, order=index}
end
local function outgoing(s)
    local raw = s.stats.EnemyDamageTaken
    local group = {rows={}, known=raw.known, total=raw.total, partial=raw.partial}
    local units = {rows={}, known=raw.known, total=raw.total, partial=raw.partial}
    local seen, byName = {}, {}
    for i, source in ipairs(raw.rows) do
        local npc = source.npc or source.cid
        local key = npc and "npc:"..npc or "name:"..source.name
        local g = seen[key]
        if not g then
            g = enemy(source.name, key, source.icon, i)
            seen[key], group.rows[#group.rows+1] = g, g
            g.npc, g.sources, g.distinct = npc, {}, true
            byName[g.name] = (byName[g.name] or 0)+1
        end
        g.amount = g.amount+source.amount
        g.sources[#g.sources+1] = source
        if not source.guid or source.ambiguous then g.distinct = false end
    end
    for _, g in ipairs(group.rows) do
        local name = g.name
        if byName[name] > 1 and g.npc then name = name.." · NPC "..g.npc end
        g.label = name
        if g.distinct and #g.sources > 1 then
            group.canSplit, units.canSplit = true, true
            g.label = name.." ×"..#g.sources
            -- Blizzard sends the list in damage order. A stable identifier,
            -- not this rank, distinguishes two spawns after a late refresh.
            table.sort(g.sources, function(a,b) return a.guid < b.guid end)
            for i, source in ipairs(g.sources) do
                local u = enemy(g.name, source.guid, source.icon, #units.rows+1)
                u.amount, u.npc, u.group = source.amount, g.npc, g.person
                u.sources, u.label = {source}, name.." #"..i
                units.rows[#units.rows+1] = u
            end
        else
            units.rows[#units.rows+1] = g
        end
    end
    table.sort(group.rows, rank)
    table.sort(units.rows, rank)
    s.enemyGroups, s.enemyUnits = group, units
end

-- Attacker / victim and ability are independent breakdowns of the same
-- number. Only the selected dimension contributes to the displayed shares.
local function column() return {rows={}, seen={}, sum=0} end
local function add(c, key, source, amount, member)
    local item = c.seen[key]
    if not item then
        item = {amount=0, name=source.name, order=#c.rows+1, icon=source.icon, spell=source.spell}
        if member then
            item.contributor, item.person, item.class = true, source.person, source.class
            item.mine, item.pet = source.mine, source.pet
        end
        c.rows[#c.rows+1], c.seen[key] = item, item
    end
    item.amount, c.sum = item.amount+amount, c.sum+amount
end
local function skill(c, e, value)
    if e.spell then add(c, e.spell, e, value) end
end
local function finish(row)
    for _, c in ipairs({row.members, row.abilities}) do
        c.seen = nil
        table.sort(c.rows, rank)
        for i, entry in ipairs(c.rows) do entry.localIndex = i end
        c.conflict = c.sum > row.amount
        if c.sum > 0 and c.sum < row.amount then
            c.rows[#c.rows+1] = {name=T("其他","Other"), amount=row.amount-c.sum, rest=true}
        end
    end
end
local function collect(s, row)
    if row.members then return end
    row.members, row.abilities = column(), column()
    local retry
    for _, source in ipairs(row.sources) do
        local entries = F.details(s, "EnemyDamageTaken", source)
        if not source.entries and F.locked() then retry = true end
        if source.partial or source.ambiguous then row.partial = true end
        -- Check each spawn before merging. An overcount for one cannot
        -- be offset by missing details for another, in either dimension.
        local skills = source.skills or not source.byUnit and entries or {}
        local skillSum = 0
        for _, e in ipairs(skills) do
            if e.spell then skillSum = skillSum + e.amount end
        end
        local multi = #row.sources > 1
        if source.conflictingSpells or skillSum > source.amount then row.partial = true end
        if source.byUnit and not (multi and source.conflictingSpells) then
            for _, e in ipairs(entries) do
                -- Without a roster identity, even matching short names on
                -- different spawns can belong to two different people.
                add(row.members, e.person or e, e, e.amount, true)
            end
        end
        if not multi or skillSum <= source.amount then
            for _, e in ipairs(skills) do skill(row.abilities, e, e.amount) end
        end
    end
    finish(row)
    if retry then row.retry = true end
end
function F.enemyParts(s, row, useSpells)
    if row.retry and not F.locked() then row.members, row.retry = nil, nil end
    collect(s, row)
    local members, spells = row.members, row.abilities
    local showSpells = #members.rows == 0 or (useSpells and #spells.rows > 0)
    return showSpells and spells or members, not showSpells, #members.rows > 0 and #spells.rows > 0
end

-- DamageTaken is grouped per victim. The game describes attackers by
-- name, not by GUID. Never spread a name across the spawns seen above.
local function incoming(s)
    local data = s.stats.DamageTaken
    local result = {rows={}, total=data.total, known=data.known, partial=data.partial}
    local seen, icons, retry = {}, {}
    for _, source in ipairs(s.stats.EnemyDamageTaken.rows) do
        if icons[source.name] == nil then icons[source.name] = source.icon
        elseif icons[source.name] ~= source.icon then icons[source.name] = false end
    end
    local function count(name, victim, value, e)
        if value <= 0 then return end
        local key = name and "name:"..name or "unknown"
        local g = seen[key]
        if not g then
            g = enemy(name or T("未归属来源","Unattributed"), key, icons[name], #result.rows+1)
            g.members, g.abilities, g.unknown = column(), column(), not name
            seen[key], result.rows[#result.rows+1] = g, g
        end
        g.amount = g.amount+value
        add(g.members, victim, victim, value, true)
        if e then skill(g.abilities, e, value) end
    end
    for _, victim in ipairs(data.rows) do
        local entries = F.details(s, "DamageTaken", victim)
        if not victim.entries and F.locked() then retry = true end
        local rest = victim.amount
        if not victim.conflictingSpells then
            for _, e in ipairs(entries) do
                local credited = e.enemyName and e.attributed or 0
                if credited > 0 then count(e.enemyName, victim, credited, e) end
                count(nil, victim, e.amount-credited, e)
                rest = rest-e.amount
            end
        end
        count(nil, victim, rest)
    end
    for _, row in ipairs(result.rows) do finish(row) end
    table.sort(result.rows, function(a,b)
        if a.unknown ~= b.unknown then return b.unknown end
        return rank(a,b)
    end)
    if not retry then s.enemyIncoming = result end
    return result
end
function F.enemyView(s, taken, individual)
    if taken then return s.enemyIncoming or incoming(s) end
    if not s.enemyGroups then outgoing(s) end
    return individual and s.enemyUnits or s.enemyGroups
end
