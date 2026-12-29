-- Which boss and which instance a fight belongs to. Only an encounter result
-- or the segment's own name decides; nothing is guessed from size or duration.
local _, F = ...
if not F.active then return end
local T = F.T

-- Only discard a numeric pull counter, never a second creature's name.
function F.segmentKey(label)
    return (F.nameKey(label):gsub("%(%d+%)$",""):gsub("（%d+）$",""):gsub("%[%d+%]$",""):gsub("#%d+$",""))
end
function F.bossFor(s)
    if not s then return end
    -- A result for an encounter the catalogue does not list is a boss we do
    -- not know. Its name alone could belong to a boss in another instance.
    if s.encounter then return F.encounters[s.encounter] end
    local name = F.text(s.name)
    if name then return F.named[F.segmentKey(name)] or nil end
end

-- A marked segment can be called "Unknown target" even though the
-- encounter event identified its boss. Keep the raw name for matching
-- across resets and reloads, and use a meaningful label on screen.
function F.unnamed(name)
    return not name or name == UNKNOWN or name == UNKNOWNOBJECT or name == UNKNOWNBEING
        or name == T("战斗", "Fight") or name == T("未知目标", "Unknown target")
        or name == "Unknown" or name == "Unknown Target"
end
function F.fightName(s)
    if not F.unnamed(s.name) then return s.name end
    local boss = F.bossFor(s)
    if boss then return boss.name end
    local r = F.pulls.find(s.pull)
    return r and not F.unnamed(r.name) and r.name or T("首领", "Boss")
end

function F.instFor(s)
    local boss=F.bossFor(s)
    if boss then return boss.zone end
    -- An encounter outside the catalogue can still have a map recorded at pull time.
    if s and s.map and s.map ~= 229 then return F.zones[tostring(s.map)] end
    -- Only use the current zone when the panel has no selected historical pull.
    if not s and not F.locked() then
        local inside,_,map = F.zone()
        -- Blackrock Spire has two wings on map 229. Only the encounter tells them apart.
        if inside and map and map~=229 then return F.zones[tostring(map)] end
    end
end

-- Trust the encounter and the instance where it was observed, never a party size,
-- the player's current location when reviewing an old fight, or elapsed time.
function F.instanceKind(s)
    if s.kind == "party" or s.kind == "raid" then return s.kind end
    local zone = F.instFor(s)
    if zone then return zone.raid and "raid" or "party" end
    if s.map == 229 then return "party" end
end

-- How far tonight's raid is in an instance: the boss that is ahead, the one it pulled last, and
-- when each boss fell. After a kill the next one that still stands is ahead. What fell on another
-- evening of the same lockout is not known.
function F.standing(zone)
    local list, tonight = F.pulls.tonight()
    local last, fell = nil, {}
    for _, r in ipairs(tonight and list or {}) do
        local boss = F.encounters[r.encounter]
        if boss and boss.number then
            if boss.zone == zone then last = boss end
            if r.result == "kill" then fell[boss] = r.at or "" end
        end
    end
    local ahead, count = last or zone.guide[1], #zone.guide
    if fell[ahead] then
        for i = ahead.number, ahead.number+count-2 do
            local boss = zone.guide[i%count+1]
            if not fell[boss] then ahead = boss; break end
        end
    end
    return ahead, last, fell
end
