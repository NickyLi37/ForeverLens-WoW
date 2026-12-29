-- The roster has locations, not entry times. Only report an observed transition
-- from an empty raid to a single, previously present member in that raid.
local _, F = ...
if not F.active then return end
local A, T = {}, F.T
F.arrival = A
local prefix = "[ForeverLens] "
local seen, previous, pending, timer, poll, heard = {}
local function raidFor(zone)
    for _, z in ipairs(F.raids) do
        if zone == z.name or zone == z.en then return z end
    end
end
local function active()
    return F.db and F.db.arrival ~= "off" and type(GetRaidRosterInfo) == "function"
        and F.call(IsInRaid) and F.share.channel() == "RAID"
end
local function location(i, inside, kind, map)
    local ok, name, _, _, _, _, _, zone, online = pcall(GetRaidRosterInfo, i)
    if not ok then return end
    name, zone, online = F.plain(name), F.plain(zone), F.plain(online)
    if type(name) ~= "string" or name == "" or #name > 100 or name:find("[|%c]")
        or name == UNKNOWNOBJECT or name == UNKNOWN or online == nil then return end
    if not online then return false end
    local me = F.call(UnitIsUnit, "raid"..i, "player")
    if me and inside and kind == "raid" and map then
        local z = F.zones[tostring(map)]
        if z and z.raid then return name, z, true end
    end
    if type(zone) ~= "string" or zone == "" or zone == UNKNOWNOBJECT or zone == UNKNOWN
        or zone == "Unknown" or zone == "未知" or zone:match("^%?+$") then return end
    return name, raidFor(zone), me
end
local function roster()
    local count = F.number(F.call(GetNumGroupMembers))
    if not count or count < 2 or count > 40 then return end
    local inside, kind, map = F.zone()
    if kind == "pvp" or kind == "arena" or kind == "scenario" then return end
    local byName, first, slot = {}, {}
    for i=1,count do
        local name, z, me = location(i, inside, kind, map)
        if name == nil then return end
        if name then
            if byName[name] then return end
            byName[name] = z or true
            if me then slot = i end
            -- A tie stays a tie even if a third member follows.
            if z then first[z] = first[z] == nil and {name=name, slot=i} or false end
        end
    end
    return byName, first, slot
end
local function notice(entrant, z, slot)
    local name = entrant.name
    local line = name .. " " .. T("首位进入","was first to enter") .. " " .. z.name
    if F.db.hideNames then
        F.say(z.name .. " · " .. T("已有成员进本","A member has entered"))
    elseif F.db.arrival ~= "raid" or not slot then
        F.say(line)
    else
        -- The entrant gets the first turn even at the bottom of the roster.
        -- Other clients keep their relative order. Leave room for a slow
        -- chat echo and cancel the whole wait as soon as one arrives.
        if heard and GetTime()-heard < 10 then return end
        local turn = slot == entrant.slot and 0 or slot < entrant.slot and slot or slot-1
        local ticket = {}
        pending = ticket
        C_Timer.After(.25 + .60 * turn, function()
            if pending ~= ticket then return end
            pending = nil
            if not active() or F.db.arrival ~= "raid" or F.db.hideNames or F.locked() then return end
            local members = roster()
            if not members or members[name] ~= z then return end
            if not F.share.send(prefix .. line, "RAID") then F.say(line) end
        end)
    end
end
function A.hear(message)
    if not F.db or F.db.arrival ~= "raid" then return end
    message = F.plain(message)
    if type(message) == "string" and message:sub(1,#prefix) == prefix then
        -- A later slot may still have a timer when the early-echo window
        -- expires. Invalidate that ticket now, without retaining chat text.
        heard, pending = GetTime(), nil
    end
end
function A.pause()
    previous, pending, timer, poll = nil, nil, nil, nil
end
function A.clear()
    A.pause()
    seen, heard = {}, nil
end
local function scan()
    if not active() then A.pause(); return end
    if F.locked() then A.pause(); return end
    local members, first, slot = roster()
    if first then
        for z, entrant in pairs(first) do
            if not seen[z] and entrant and previous and previous[entrant.name] then notice(entrant, z, slot) end
            seen[z] = true
        end
    end
    previous = members
    -- While forming outside, sample slowly in case a zone change doesn't
    -- raise a roster event. Stop polling when the raid is underway.
    if not poll and (not first or not next(first)) then
        local ticket = {}
        poll = ticket
        C_Timer.After(2.5, function()
            if poll ~= ticket then return end
            poll = nil
            if not timer then scan() end
        end)
    end
end
function A.watch()
    if timer or not active() then return end
    local ticket = {}
    timer = ticket
    C_Timer.After(.15, function()
        if timer ~= ticket then return end
        timer = nil
        scan()
    end)
end
function A.set(mode)
    if mode ~= "raid" and mode ~= "private" and mode ~= "off" then return end
    if mode == F.db.arrival then return end
    F.db.arrival, pending = mode, nil
    if mode == "off" then A.clear() else A.watch() end
end
