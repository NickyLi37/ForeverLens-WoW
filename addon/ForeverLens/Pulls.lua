-- Every boss pull of the last evenings. The client keeps 30 segments and clears them in a new
-- instance, so the number of an attempt, the comparison with the one before and the evening's
-- page need a list of their own. A record says which boss, how it ended and when people began
-- to die. It never names a player.
local _, F = ...
if not F.active then return end
local P = {}
F.pulls = P
local most, oldest = 240, 21*86400
-- Four hours without a pull begin another evening. A raid may well go past midnight.
local pause = 4*3600
P.pause = pause

local function now() return F.number(F.call(time)) end
-- A date the way the client writes it, with the day of the week in front of it or behind. In a
-- sentence that is long enough already it can be "bare".
local days = {}
for name in F.T("周日 周一 周二 周三 周四 周五 周六","Sun Mon Tue Wed Thu Fri Sat"):gmatch("%S+") do days[#days+1] = name end
function P.day(when, bare)
    local function part(form) return tonumber(F.call(date, form, when) or "") end
    local month, day, name = part("%m"), part("%d"), not bare and days[(part("%w") or 7)+1]
    if not month or not day then return end
    if F.zh then return month .. " 月 " .. day .. " 日" .. (name and " " .. name or "") end
    return (name and name .. " " or "") .. (F.text(F.call(FormatShortDate, day, month)) or month .. "/" .. day)
end
-- What is known about the deaths of a pull: how many, how many records wait for confirmation, the
-- first and its last hit, and the first cluster with its end, its size, the spell they shared, how
-- many fell to that, and how many had fallen before. Enough for the verdict when the report itself
-- is gone.
local facts = {"deaths", "pending", "first", "spell", "fell", "till", "group", "cause", "hits", "before"}
-- Only fields that are named here survive a login.
local function known(r)
    if type(r) ~= "table" or not F.number(r.n) or not F.number(r.encounter) then return end
    if r.result ~= "kill" and r.result ~= "wipe" then return end
    local record = {n=r.n, encounter=r.encounter, name=F.text(r.name), result=r.result, map=F.number(r.map),
        length=F.number(r.length), when=F.number(r.when), at=type(r.at) == "string" and r.at:match("^%d%d:%d%d$") or nil,
        size=F.number(r.size), reset=r.reset == true or nil, skipped=F.number(r.skipped),
        kind=(r.kind == "party" or r.kind == "raid") and r.kind or nil}
    for _, key in ipairs(facts) do record[key] = F.number(r[key]) end
    -- "3 to Starfall" needs both.
    if not record.cause or not record.hits then record.cause, record.hits = nil, nil end
    return record
end
function P.load(saved)
    local list, today = {}, now()
    for _, raw in ipairs(type(saved) == "table" and saved or {}) do
        local r = known(raw)
        -- A clock that was set back must not keep a record for ever.
        if r and not (today and r.when and math.abs(today-r.when) > oldest) then list[#list+1] = r end
    end
    table.sort(list, function(a, b) return a.n < b.n end)
    while #list > most do table.remove(list, 1) end
    return list
end
function P.find(n)
    local list = n and F.db and F.db.pulls or {}
    for i = #list, 1, -1 do
        if list[i].n == n then return list[i], i end
    end
end
-- Pulled and run back at once: nobody hit anything and nobody fell. That is no attempt.
local short = 15
-- The end of a pull. The catalogue knows the names of its bosses; another one keeps the client's.
-- The meter may have no segment at all for a short one, so it counts once there are numbers.
function P.add(p)
    local list = F.db.pulls
    local last = list[#list]
    -- A meter that was emptied on the way counts from there. The pull began earlier.
    local skipped = p.length and p.duration and p.duration-p.length or 0
    local record = {n=(last and last.n or 0)+1, encounter=p.encounter, result=p.result, map=p.map, kind=p.kind, size=p.size,
        length=p.duration, when=now(), at=p.at, name=not F.encounters[p.encounter] and p.name or nil,
        reset=p.result == "wipe" and p.duration and p.duration < short or nil, skipped=skipped > 2 and skipped or nil}
    list[#list+1] = record
    if #list > most then table.remove(list, 1) end
    return record
end
-- An empty, instant reset is no pull.
function P.drop(n)
    local _, i = P.find(n)
    if i then table.remove(F.db.pulls, i) end
end
-- What the numbers say about the deaths, once they can be read. Late rows correct it. A read after
-- members have left, or after the client forgot what hit them, knows less and changes nothing.
local function poorer(new, old, s)
    if not old.deaths or new.deaths > old.deaths then return false end
    return new.deaths < old.deaths or (s.hidden or 0) > 0 or (new.group or 0) < (old.group or 0)
        or old.cause and not new.cause or old.spell and not new.spell or false
end
function P.facts(s)
    local deaths, r = s.stats and s.stats.Deaths, s.review
    -- A list with holes and nobody on it does not say that nobody fell.
    if not r or not deaths or not deaths.known or deaths.partial and r.deaths == 0 and not deaths.pending then return end
    local group = r.group
    local function spell(hit) return hit and (hit.spell and hit.spell > 0 and hit.spell or hit.melee and 6603) or nil end
    local now = {deaths=r.deaths, pending=deaths.pending}
    if r.first then now.first, now.spell = r.first.time, spell(r.first.lastHit) end
    if #group > 0 then
        now.fell, now.till, now.group, now.before = group[1].time, group[#group].time, #group, r.before
        now.cause, now.hits = spell(r.common), r.common and r.count or nil
    end
    return now
end
function P.note(s)
    local record, now = P.find(s.pull), P.facts(s)
    if not record then return end
    record.length = record.length or s.duration
    record.reset = record.result == "wipe" and (record.length or 0) < short and #s.stats.Deaths.rows == 0 and not F.hasMeterRows(s) or nil
    if not now or poorer(now, record, s) then return end
    for _, key in ipairs({"first", "fell", "till"}) do now[key] = now[key] and now[key]+(record.skipped or 0) end
    for _, key in ipairs(facts) do record[key] = now[key] end
end

-- The pulls of one evening, oldest first. "from" is the index of its last pull.
local function sameNight(a, b)
    return a and a.when and b.when and math.abs(a.when-b.when) < pause
end
local function evening(from)
    local list, out, first = F.db.pulls, {}, from
    while sameNight(list[first-1], list[first]) do first = first-1 end
    for i = first, from do out[#out+1] = list[i] end
    return out
end
-- Both the directory and the fight list need all visible attempt numbers.
-- Walk the saved pulls once instead of reconstructing a night for each row.
function P.index()
    local records, counts, nights, totals, first = {}, {}, {}, {}, nil
    for i, r in ipairs(F.db.pulls) do
        if not sameNight(F.db.pulls[i-1], r) then first, totals = r.n, {} end
        records[r.n], nights[r.n] = r, first
        if not r.reset then
            totals[r.encounter] = (totals[r.encounter] or 0)+1
            counts[r.n] = totals[r.encounter]
        end
    end
    return records, counts, nights
end
-- The newest evening, and whether it is still going on.
function P.tonight(instancesOnly)
    local list = F.db.pulls
    local at, today = #list, now()
    -- An old world boss or an empty reset on a later day must not hide
    -- the most recent playable night. Keep the saved records intact.
    while instancesOnly and at > 0 and (list[at].reset or not F.instanceKind(list[at])) do at = at-1 end
    local last = list[at]
    if not last then return {}, false end
    return evening(at), today ~= nil and last.when ~= nil and math.abs(today-last.when) < pause
end
-- Which attempt at this boss a pull was that evening, the one before it, its own record, and the
-- number of the evening's first pull. The sample is nobody's pull: in place of a number it brings
-- the finished answer.
function P.attempt(n)
    if type(n) == "table" then return n.count end
    local record, at = P.find(n)
    if not record or record.reset then return end
    local count, before, night = 0, nil, evening(at)
    for _, r in ipairs(night) do
        if r.encounter == record.encounter and not r.reset then
            count = count+1
            if r ~= record then before = r end
        end
    end
    return count, before, record, night[1].n
end
-- What a pull is measured by: when the raid began to die, never how long it lasted. "fell" is
-- missing when nobody did, "before" when there was no earlier attempt or it has no such time.
-- A report whose clock began after the pull has neither.
function P.compare(n)
    if type(n) == "table" then return n end
    local count, before, record = P.attempt(n)
    if not record then return end
    local list, current = P.tonight()
    local tonight = current and #list > 0 and list[1].n <= record.n or false
    local whole = not record.skipped
    return {count=count, tonight=tonight, fell=whole and record.fell and F.time(record.fell) or nil,
        before=whole and before and before.fell and F.time(before.fell) or nil, previous=before, record=record}
end
function P.boss(r)
    local boss = F.encounters[r.encounter]
    return boss, boss and boss.name or not F.unnamed(r.name) and r.name or F.T("首领", "Boss")
end
-- The bosses of an evening, the newest first. The pulls of each stay in the order they were made.
function P.bosses(list)
    local out, seen = {}, {}
    for i = #list, 1, -1 do
        local r = list[i]
        local b = seen[r.encounter]
        if not r.reset then
            if not b then
                local boss, name = P.boss(r)
                b = {encounter=r.encounter, boss=boss, name=name, map=r.map, pulls={}, kills=0, wipes=0}
                seen[r.encounter], out[#out+1] = b, b
            end
            table.insert(b.pulls, 1, r)
            if r.result == "kill" then b.kills = b.kills+1 else b.wipes = b.wipes+1 end
        end
    end
    return out
end
-- The last evening in an instance before the current one: its date, the bosses that fell and
-- the pulls that failed on each boss.
function P.visit(map)
    if not map then return end
    local list, today = F.db.pulls, now()
    local i = #list
    local last = list[i]
    if last and today and last.when and math.abs(today-last.when) < pause then i = i-#evening(i) end
    while i > 0 do
        local night, here = evening(i), {}
        for _, r in ipairs(night) do
            local boss = F.encounters[r.encounter]
            -- Blackrock Spire is one map with two entries in the catalogue.
            local home = boss and tonumber(boss.zone.key:match("^%d+")) or r.map
            if home == map then here[#here+1] = r end
        end
        if #here > 0 then
            -- An evening bears the date on which it began.
            local visit = {when=here[1].when, bosses={}, kills=0}
            for _, b in ipairs(P.bosses(here)) do
                visit.bosses[b.encounter] = b
                if b.kills > 0 then visit.kills = visit.kills+1
                -- The boss a raid was held up by: the one with the most failed pulls that never fell.
                elseif not visit.stuck or b.wipes > visit.stuck.wipes then visit.stuck = b end
            end
            return visit
        end
        i = i-#night
    end
end
