-- Which boss and which instance a fight belongs to. Only an encounter result
-- or the segment's own name decides; nothing is guessed from size or duration.
local _, F = ...
if not F.active then return end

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

function F.instFor(s)
    local boss=F.bossFor(s)
    if boss then return boss.zone end
    -- Only use the current zone when the panel has no selected historical pull.
    if not s and not F.locked() then
        local inside,_,map = F.zone()
        -- Blackrock Spire has two wings on map 229. Only the encounter tells them apart.
        if inside and map and map~=229 then return F.zones[tostring(map)] end
    end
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
