-- Who was first in the raid. The roster has places and no entry times, so the last known place of
-- every member is kept, and only somebody who was seen outside before can be the first inside.
-- A member the client says nothing about (offline, loading, far away) stays where they were.
-- Of twenty players with this addon one speaks: they agree over the addon channel, and the first
-- line heard in raid chat silences the others in any language. Whoever comes later asks there first.
local _, F = ...
if not F.active then return end
local A, T = {}, F.T
F.arrival = A
local prefix, tag = "[ForeverLens] ", "ForeverLens"
local units, raids = {}, {}
for i = 1, 40 do units[i] = "raid" .. i end
-- By name: the raid somebody is in or true for anywhere else, whether they lay dead out there, and
-- the round they were last read in.
local place, fallen, met = {}, {}, {}
local round, due, away, blind, veil, strange, poked, began = 0, nil, false, false, nil, nil, false, nil
-- What /fl lab shows: how often a place changed and an event told of it, and the addon channel with
-- the longest time a word took to come back.
local counts = {moved=0, told=0, sent=0, back=0, others=0, slowest=0}
-- Seconds from the first sight of somebody inside to the verdict, less for the own entry, how close
-- two are who came in together, and how long a line is held back before nobody wants it any more.
local watchFor, ownFor, together, holdFor = 2, 1, 1, 60
-- How long a client waits after its word to the others, for a message may take a second each way, and
-- how far apart those speak who come one after the other.
local waitFor, apart, tieGap = 2, 1.25, 3
-- How long a raid stands empty until the next one in is the first again, and when a line that never
-- showed in raid chat is given up. Where this client cannot tell, somebody else has that long to say it.
local empties, lost, patience = 1800, 5, 10

local function wipeAll(...)
    for _, t in ipairs({...}) do for key in pairs(t) do t[key] = nil end end
end
-- The client's own names of the areas of each raid. The one in the roster comes from there, and in
-- one language it differs from the name of the instance.
local areaIDs = {["2981"]={16597, 16587, 16590, 16805, 17845}, ["249"]={2159},
    ["3052"]={16871, 17179, 17180, 17181, 17182, 17183, 17184, 17185, 17186, 17187, 17188, 17189}}
local areas
local function raidFor(zone)
    if not areas then
        areas = {}
        for _, z in ipairs(F.raids) do
            for _, id in ipairs(areaIDs[z.key] or {}) do
                local name = F.text(F.call(C_Map and C_Map.GetAreaInfo, id))
                if name then areas[name] = z end
            end
            areas[z.name], areas[z.en] = z, z
        end
    end
    return areas[zone]
end
local blank = {["Unknown"]=true, ["未知"]=true, ["Offline"]=true, ["离线"]=true, ["離線"]=true}
local function unreadable(text)
    return not text or blank[text] or text:match("^%?+$") or text == UNKNOWNOBJECT or text == UNKNOWN
        or text == PLAYER_OFFLINE or text == FRIENDS_LIST_OFFLINE
end
local function identity(name)
    name = F.plain(name)
    if type(name) == "string" and #name <= 100 and not name:find("[|%c]") and not unreadable(name ~= "" and name or nil) then return name end
end
-- The player's own place comes from the instance, never from the roster: it is there right after a
-- loading screen, and the roster leaves the own row empty after a reload.
local function own()
    local inside, kind, map = F.zone()
    if inside == nil then return end
    if inside and kind == "raid" then
        local z = map and F.zones[tostring(map)]
        return z and z.raid and z or map and true or nil
    end
    return true
end
local function active()
    return F.db and F.db.arrival ~= "off" and type(GetRaidRosterInfo) == "function"
        and F.call(IsInRaid) and F.share.channel() == "RAID"
end
local function state(z)
    raids[z] = raids[z] or {count=0, claims={}}
    return raids[z]
end
-- "since" is when it was settled and "last" when somebody was last seen inside.
local function finish(z, why, number)
    local r, now = state(z), GetTime()
    A.last = {zone=z, why=why, number=number, text=r.text, clock=date and date("%H:%M") or "", at=now}
    r.done, r.list, r.text, r.claimed = why, nil, nil, nil
    r.claims, r.since, r.last = {}, now, now
end
-- The group has been in there, by a line in raid chat or the word of another client, and somebody was
-- inside so many seconds ago.
local function known(z, ago, why)
    if ago > empties then return end
    local r, last = state(z), GetTime()-ago
    if r.done then last = math.max(last, r.last) else finish(z, why) end
    r.said, r.last = true, last
end
-- Whether this client can tell the others so. Its own verdict counts only when nobody can be about to
-- speak of the same entry any more, and a boss fought earlier tonight says nothing about this group.
local function sure(r)
    return r.said or r.done and r.done ~= "tonight" and GetTime()-r.since > 2*holdFor
end
local company
local function forget()
    wipeAll(raids, place, fallen, met)
    strange, A.looked, company = nil, nil, nil
end

local function sentence(group, z)
    local names = {}
    for i, c in ipairs(group) do names[i] = c.name end
    return table.concat(names, F.zh and "、" or ", ") .. " "
        .. (#names == 1 and T("首位进入","was first to enter") or T("最先进入","were first to enter")) .. " " .. z.name
end
-- A word to the other clients: a raid, a digit and a number. With 0, 1 or 2 somebody wants to speak
-- of that raid, the more the surer, and the lower number goes first. 3 answers that the group has been
-- in there, and the number is how many seconds ago. Raid 0 asks about all of them.
local function word(map, digit, value)
    return F.call(C_ChatInfo and C_ChatInfo.SendAddonMessage, tag, "A1 " .. map .. " " .. digit .. " " .. value, "RAID")
end
-- The own number stays the same for the whole evening, so that a word said again replaces the old one.
-- With a 1 before it this client speaks last: it only knows two or three who were first.
local rank
local asked = {}
local function ask(map, grade, several)
    rank, asked[map] = rank or tostring(math.random(100000, 999999)), GetTime()
    local number = (several and "1" or "") .. rank
    if word(map, grade, number) then counts.sent = counts.sent+1 end
    return tonumber(number)
end
-- Without addon messages, rotate through every third seat to separate neighbours.
-- Give the first few observers time for a very slow chat echo. Fit even the last
-- observer of a full raid into the minute before an announcement goes stale.
local function fallback(slot, count)
    if not slot then return holdFor-3, holdFor-2 end
    local rows, column = math.ceil(count/3), (slot-1)%3
    local row = math.floor((slot-1)/3)
    local ahead = column*rows+(column == 1 and rows-1-row or row)
    local last = 3*rows-1
    local reserve = (last-ahead)*math.min(1.8, 44/last)
    -- With conflicting votes let an uncontested winner finish first. Take
    -- one seat from each party in turn, spreading neighbours across the minute.
    local parties = math.ceil(count/5)
    local order = (slot-1)%5*parties+math.floor((slot-1)/5)
    return 4+math.min(3.4*ahead, 52-reserve), 18+order*math.min(3.4, (holdFor-20)/(5*parties-1))
end
-- Whoever went in speaks first, then those who watched, one after the other.
local function turn(z, r, now, slot)
    -- Two loading screens can end together. Each entrant sees themselves first. Use the same
    -- roster order even if the addon channel only reaches some of them.
    if r.ahead then
        if r.ahead > 0 and r.retries == 0 and now-r.claimed >= ownFor then
            r.retries = 1
            ask(z.key, r.grade)
        end
        return r.claimed+waitFor+r.ahead*tieGap
    end
    local at, before, witness = r.claimed, 0, company
    local best, contender, challenge
    for other, c in pairs(r.claims) do
        if now-c.at >= holdFor then
            r.claims[other] = nil
        else
            if c.grade == 1 then
                witness = true
                local number = tonumber(other)
                best = math.min(best or number, number)
                if c.repeated then
                    contender = math.max(contender or 0, number)
                    challenge = math.max(challenge or 0, c.at)
                end
            end
            if c.grade > r.grade or c.grade == r.grade and tonumber(other) < r.number then
                at, before = math.max(at, c.at), before+1
            end
        end
    end
    -- Only a potential leader repeats a lost vote. Space the retries out and
    -- stop at three, even if the channel remains silent. Never repeat raid chat.
    if r.grade == 1 and before == 0 and (witness or not r.echo) and
        r.retries < 3 and now-r.claimed >= waitFor+r.retries then
        r.retries = r.retries+1
        ask(z.key, r.grade)
    end
    if not r.echo and not next(r.claims) then
        local later = math.min(holdFor-2, r.wait+(r.group-1)*tieGap)
        return r.claimed+(r.grade == 2 and waitFor or later)
    end
    -- Leave time for a later observer's word, and for the winning line to travel back over
    -- a slow connection. An entrant with no tie keeps the fast path.
    local delay = r.echo and math.min(r.echo-r.claimed, 3) or 1
    local ready = r.grade == 2 and r.claimed or r.claimed+delay+1.5
    if r.grade == 1 and before == 0 then
        -- On a slow channel a second vote can still be in flight. Another
        -- leading observer may be about to post if it cannot hear this one.
        ready = math.max(ready, r.claimed+1+2*delay)
        if not witness and delay > 1 then ready = math.max(ready, r.claimed+waitFor+2*delay) end
        if not r.echo or delay >= 3 and not next(r.claims) then
            ready = math.max(ready, r.claimed+r.backup)
        elseif challenge or delay >= 3 then
            -- A slow vote can leave more than one apparent winner. Let those
            -- with an echo take three turns before any runner-up takes over.
            ready = math.max(ready, r.claimed+8+((slot or 1)-1)%3*tieGap)
        end
    end
    if r.grade == 1 and witness then
        -- Order the leaders' three-second window by the same number as the vote.
        -- If the winner stays silent, use distinct roster turns. Two witnesses can
        -- have heard just the winner and both think they are next.
        if before > 0 then
            -- Two other observers may both be bidding because they cannot hear
            -- each other. Pass along the lower anonymous number only once.
            if not r.relayed and contender and best < contender and best < r.number then
                r.relayed = true
                if word(z.key, 1, best) then counts.sent = counts.sent+1 end
            end
            if challenge or not r.echo or delay > 1 then return r.claimed+r.backup end
            return math.max(at+3, r.claimed+5)+(slot or 40)+2*delay
        end
        ready = math.max(ready, r.claimed+3+2*math.max(0, delay-.5)+(r.number-100000)/300000)
    end
    if r.grade == 1 and r.group > 1 then
        local later = (witness or next(r.claims)) and (r.group-1)*tieGap+delay+1 or tieGap
        ready = math.max(ready, r.start+waitFor+later)
    end
    return math.max(ready, at+waitFor)+before*math.max(apart, delay+1)
end
-- One raid that somebody just entered. Called with every look until it is settled.
local function step(z, r, now, slot, count)
    for i = #r.list, 1, -1 do
        if place[r.list[i].name] ~= z then table.remove(r.list, i) end
    end
    if #r.list == 0 then r.list, r.text, r.claimed = nil, nil, nil; return end
    if now-r.start > holdFor then finish(z, "late"); return end
    if strange and math.abs(r.start-strange) < 30 then known(z, 0, "heard"); return end
    local first = r.list[1]
    if not r.text then
        local group = {}
        for _, c in ipairs(r.list) do
            if c.sight <= first.sight+(first.blind and 0 or together) then group[#group+1] = c end
        end
        -- Two or three seen at once after a time without a look are the first inside as well. Only their
        -- order is not known. Of more than three nobody is named.
        if #group > 3 then
            finish(z, first.blind and "inside" or "many", #group)
            r.crowd = #group
            return
        end
        r.several = first.blind and #group > 1
        if now-r.start >= (first.me and ownFor or watchFor) then
            r.text, r.ahead, r.group = sentence(group, z), nil, #group
            if first.me and #group > 1 then
                r.ahead = 0
                for _, c in ipairs(group) do
                    if c.slot < first.slot and c.sight-first.sight <= .75 then r.ahead = r.ahead+1 end
                end
            end
        end
    end
    -- Never in a fight, never while the client refuses chat, and not within three seconds of a line
    -- sent by hand. A minute later nobody wants to know. The word to the others is void by then, for
    -- the fight ends for all of them in the same moment.
    local public = F.db.arrival == "raid" and not F.db.hideNames
    if F.locked() or F.share.locked() or public and F.share.resting then
        r.claimed = nil
        return
    end
    -- It goes out at the first sight, so that the time to watch is also the time to wait.
    if public and not r.claimed then
        r.grade, r.claimed, r.echo = first.me and 2 or first.blind and 0 or 1, now, nil
        r.wait, r.backup = fallback(slot, count)
        r.retries, r.relayed = 0, nil
        r.number = ask(z.key, r.grade, r.several)
    end
    -- Two isolated observers can each hear only their own echo. Check once
    -- during the observation window, before either can use the solo path.
    if public and not r.text and r.grade == 1 and r.retries == 0 and not company and
        not next(r.claims) and now-r.claimed >= apart then
        r.retries = 1
        ask(z.key, r.grade)
    end
    if not r.text then return end
    if F.db.hideNames then
        F.say(z.name .. " · " .. T("已有成员进本","A member has entered"))
        finish(z, "own")
    elseif F.db.arrival ~= "raid" then
        F.say(r.text)
        finish(z, "own")
    else
        if now < turn(z, r, now, slot) then return end
        local text = r.text
        local refused = function() F.say(text); finish(z, "refused") end
        if F.share.send(prefix .. text, "RAID", function() F.draw() end, refused) then finish(z, "sent") else refused() end
    end
end

-- The addon began to speak for the player with 1.7.0. Say so once, before it does.
local function consent()
    if F.account.spoken or F.db.arrival ~= "raid" or F.db.hideNames then return end
    F.account.spoken = true
    F.say(F.typed(T("谁先进团本会自动发到团队频道，用的是你的名字。不想发就输入 /fl settings，改成「仅自己」。",
        "Whoever enters a raid first is posted to raid chat, in your name. To keep it to yourself, type /fl settings and choose Just me.")))
end
-- After a reload nothing is known of the evening. What this group entered was saved, and a boss
-- fought there tells that the raid was open.
local function recall()
    local now = F.number(F.call(time))
    for key, at in pairs(now and F.db.entered or {}) do
        local z = F.zones[key]
        if z and z.raid and F.number(at) then known(z, math.max(0, now-at), "tonight") end
    end
    for _, p in ipairs(now and not A.joined and F.db.pulls or {}) do
        local z = p.map and F.zones[tostring(p.map)]
        if z and z.raid and F.number(p.when) and now-p.when < 10800 and not state(z).done then finish(z, "tonight") end
    end
end
-- In a boss fight everybody is inside.
local function fight() return F.encounter or F.underway() or F.restricted("Encounter") end
-- One look at the roster. Returns the seconds until the next one, or nil while there is nothing to watch.
local function look(now)
    if away then return end
    if not active() then
        -- A party again, or switched off. The places nobody looks at any more go stale.
        wipeAll(place, fallen, met)
        return
    end
    consent()
    if fight() then blind = true; return 3 end
    local count = F.number(F.call(GetNumGroupMembers))
    if not count or count < 2 or count > 40 then return 1 end
    local here, spot = own(), F.text(F.call(GetRealZoneText))
    -- Where the ground before the door has the name of the raid, that name says nothing.
    local outdoors = here == true and spot and raidFor(spot)
    if not A.looked then
        A.looked = true
        recall()
        ask("0", 0)
    end
    round = round+1
    local whole, mine, news = true, nil, {}
    for _, z in ipairs(F.raids) do state(z).count = 0 end
    for i = 1, count do
        local ok, name, _, _, _, _, _, zone, online, dead = pcall(GetRaidRosterInfo, i)
        name = ok and identity(name)
        if not name then whole = false
        elseif met[name] ~= round then
            met[name] = round
            local me, at = F.call(UnitIsUnit, units[i], "player") == true, nil
            zone = F.text(zone)
            -- Whoever the client draws is where the player is, whatever the roster says.
            if me or here ~= nil and F.call(UnitIsVisible, units[i]) == true then at = here
            elseif F.plain(online) and not unreadable(zone) then
                at = raidFor(zone) or true
                if at == outdoors then at = nil end
            end
            if me then mine = i end
            local was = place[name]
            if at ~= nil then
                if at ~= was then
                    if was ~= nil then
                        counts.moved = counts.moved+1
                        if poked then counts.told = counts.told+1 end
                    end
                    if at ~= true then
                        news[#news+1] = {zone=at, name=name, me=me, slot=i, sight=now, blind=not me and (blind or at == veil), known=was ~= nil, corpse=fallen[name]}
                    end
                end
                place[name] = at
                fallen[name] = at == true and F.plain(dead) and true or nil
            end
            if type(place[name]) == "table" then
                local r = state(place[name])
                r.count = r.count+1
            end
        end
    end
    -- Right after a loading screen the client may not know yet where the player is.
    poked, blind, veil = false, blind and here == nil, outdoors
    if whole then
        for name in pairs(place) do
            if met[name] ~= round then place[name], fallen[name], met[name] = nil, nil, nil end
        end
    end
    -- Somebody nobody saw outside was in there before, and the first one is not known.
    for _, c in ipairs(news) do
        if not state(c.zone).done and (not c.known or c.corpse) then finish(c.zone, c.known and "corpse" or "inside", state(c.zone).count) end
    end
    for _, c in ipairs(news) do
        local r = state(c.zone)
        -- Whoever is there already when the player's loading screen ends was faster.
        if not r.done and not (c.me and r.count > 1) then
            if not r.list then r.list, r.start, r.text, r.claimed = {}, now, nil, nil end
            r.list[#r.list+1] = c
        end
    end
    local said = A.last
    if said and said.why == "sent" and not said.back and now-said.at > lost then
        -- Neither shown in raid chat nor turned down. The player at least gets to know.
        F.say(said.text)
        said.why = "refused"
    end
    local busy, open = false, false
    for _, z in ipairs(F.raids) do
        local r = state(z)
        if r.list then step(z, r, now, mine, count) end
        -- Silence would look like a fault. Somebody who saw more may have said it by now.
        if r.crowd and now-r.since > patience then
            if not r.said then
                F.say(z.name .. " · " .. string.format(T("已有 %d 人进本，没看到谁是第一个","%d members are in. The addon did not see who was first"), r.crowd))
            end
            r.crowd = nil
        end
        busy, open = busy or r.list ~= nil, open or not r.done
        -- After half an hour with nobody inside the next one is the first again.
        if r.count > 0 then r.last = now
        elseif r.done and now-r.last > empties then r.done, r.said = nil, nil end
    end
    return busy and .25 or open and type(here) ~= "table" and 1 or 3
end
local plan
local function tick()
    local now = GetTime()
    if not due or now < due-.02 then return end
    due = nil
    local pause = look(now)
    if pause then plan(pause) end
end
function plan(delay)
    local at = GetTime()+delay
    if due and due <= at then return end
    due = at
    C_Timer.After(delay, tick)
end

-- Something may have changed. Events are only a hint: a change of place does not always come with one.
function A.watch(event)
    if not active() then return end
    if event then poked = true end
    plan(.05)
end
-- Nobody is watched during a loading screen, and nobody knows afterwards who came in meanwhile.
function A.leave() away = true end
function A.enter()
    away, blind, began = false, true, began or GetTime()
    -- What this client was about to say may have been said by now.
    for _, r in pairs(raids) do r.claimed = nil end
    wipeAll(asked)
    A.watch()
end
local function instance(category) return F.plain(category) == (LE_PARTY_CATEGORY_INSTANCE or 2) end
-- The group of a battleground comes and goes beside the raid.
function A.join(category)
    if instance(category) then return end
    forget()
    -- Right after a login this can also mean the group one has been in all evening.
    A.joined = began ~= nil and GetTime()-began > 10
    if A.joined then F.db.entered = nil end
    A.watch()
end
function A.clear(category)
    if instance(category) then return end
    forget()
    due, F.db.entered = nil, nil
end
-- What has to outlast a reload: which raids this group has entered, and when somebody was last inside.
function A.save()
    local now, kept = F.number(F.call(time)), {}
    -- Before the first look only the last session knows.
    if not A.looked or not now then return end
    for z, r in pairs(raids) do
        if r.said or r.done and r.done ~= "tonight" then kept[z.key] = now-math.floor(GetTime()-r.last) end
    end
    F.db.entered = next(kept) and kept or nil
end
function A.set(mode)
    if mode ~= "raid" and mode ~= "private" and mode ~= "off" or mode == F.db.arrival then return end
    F.db.arrival = mode
    if mode == "off" then
        A.save()
        forget()
        due = nil
    else A.watch() end
end
-- Whether a line begins with a member of this raid. Their realm may be written or not.
local function member(text)
    for name in pairs(place) do
        local short = name:match("^[^-]+")
        if text:sub(1, #short) == short and text:sub(#short+1):find("^[ ,-]") or text:sub(1, #short+3) == short .. "、" then return true end
    end
    return false
end
-- A line of this kind in raid chat, from this addon on any client. The language of the raid's name
-- can be one this client does not know. Then it counts for the raid that is being entered.
function A.hear(message)
    if not F.db or F.db.arrival == "off" then return end
    message = F.plain(message)
    local ours = A.last and A.last.why == "sent" and A.last
    -- A line the client hides may well be the own one.
    if type(message) ~= "string" then
        if ours and not ours.back then
            ours.back = true
            known(ours.zone, 0)
        end
        return
    end
    if message:sub(1, #prefix) ~= prefix then return end
    message = message:sub(#prefix+1)
    raidFor("")
    local zone
    for name, z in pairs(areas) do if message:sub(-#name) == name then zone = z end end
    if zone then
        if ours and ours.zone == zone then ours.back = true end
        known(zone, 0, "heard")
    elseif member(message) then
        strange = GetTime()
        for _, z in ipairs(F.raids) do if state(z).list then known(z, 0, "heard") end end
    end
end
-- The word of another client. It has no name in it, and nobody looks at who sent it.
function A.word(from, text, channel)
    if F.plain(from) ~= tag or F.plain(channel) ~= "RAID" or not active() then return end
    text = F.plain(text)
    if type(text) ~= "string" then return end
    local map, digit, value = text:match("^A1 (%d+) ([0-3]) (%d+)$")
    local one = map and F.zones[map]
    if not map or map ~= "0" and not (one and one.raid) then return end
    if digit == "3" then
        if one then known(one, tonumber(value), "tonight") end
        return
    end
    local mine = rank and (value == rank or value == "1" .. rank)
    if not mine and not one then company = true end
    local side = mine and "back" or "others"
    counts[side] = counts[side]+1
    if mine and asked[map] then counts.slowest = math.max(counts.slowest, GetTime()-asked[map]) end
    for _, z in ipairs(one and {one} or F.raids) do
        local r = state(z)
        if mine then
            if one and r.claimed then r.echo = r.echo or GetTime() end
        elseif sure(r) then word(z.key, 3, math.floor(GetTime()-r.last))
        elseif one then
            local old = r.claims[value]
            r.claims[value] = {grade=tonumber(digit), at=GetTime(), repeated=old and GetTime()-old.at < 4}
        end
    end
end
F.call(C_ChatInfo and C_ChatInfo.RegisterAddonMessagePrefix, tag)

-- For /fl lab.
local L = F.lab.L
local reasons = {
    sent=L("发出去了","posted"), heard=L("团队里已经有人说过","somebody else said it"), own=L("只提示了自己","shown to you only"),
    inside=L("%d 人已在里面，不知道谁先","%d already inside, first one not known"), corpse=L("有人跑尸回来，之前就进过","a corpse run, the raid was open before"),
    many=L("%d 人一起进去，分不出先后","%d went in together"), refused=L("团队频道没发出去，改为提示自己","raid chat refused it, shown to you"),
    late=L("战斗或聊天受限超过一分钟，没说","a fight or the chat lock took over a minute, dropped"), tonight=L("今晚已经进过","entered earlier tonight"),
}
local function verdict()
    local e = A.last
    if not e then
        return F.db.arrival == "off" and L("已关闭","off") or not active() and L("不在团队里","not in a raid group") or L("还没有人进本","nobody has entered yet"), "muted"
    end
    local text = string.format(reasons[e.why], e.number or 0)
    if e.why == "sent" and not e.back then text = L("发了，团队频道里没看到","sent, but it did not show in raid chat") end
    return e.clock .. "  " .. e.zone.name .. " · " .. text, e.why == "sent" and e.back and "green" or e.why == "refused" and "red" or nil
end
local function roster()
    local count = F.call(IsInRaid) and F.number(F.call(GetNumGroupMembers))
    if not count then return L("不在团队里","not in a raid group"), "muted" end
    local zoned, none, off, seen = 0, 0, 0, 0
    for i = 1, math.min(count, 40) do
        local ok, _, _, _, _, _, _, zone, online = pcall(GetRaidRosterInfo, i)
        if not ok or not F.plain(online) then off = off+1
        elseif unreadable(F.text(zone)) then none = none+1 else zoned = zoned+1 end
        if F.call(UnitIsVisible, units[i]) == true then seen = seen+1 end
    end
    return string.format(L("%d 人 · 有区域 %d · 没区域 %d · 离线 %d · 在身边 %d","%d members · zone %d · no zone %d · offline %d · near %d"), count, zoned, none, off, seen)
end
local function position()
    local inside, kind, map = F.zone()
    local mine
    for i = 1, F.call(IsInRaid) and 40 or 0 do
        if F.call(UnitIsUnit, units[i], "player") == true then
            local ok, _, _, _, _, _, _, zone = pcall(GetRaidRosterInfo, i)
            mine = ok and F.text(zone) or L("空的","empty")
            break
        end
    end
    return (F.text(F.call(GetRealZoneText)) or "—") .. " · " .. tostring(kind or "?") .. " " .. (map or "?")
        .. (mine and " · " .. L("名单里：","in the roster: ") .. mine or "")
end
F.lab.add(110, L("首位进本通报","First in the raid"), verdict)
F.lab.add(120, L("团队名单","Raid roster"), roster)
F.lab.add(121, L("自己的位置","Own place"), position)
F.lab.add(122, L("进出副本","Changes of place"), function()
    return string.format(L("%d 次 · 其中 %d 次有事件","%d · with an event %d"), counts.moved, counts.told)
end)
F.lab.add(130, L("插件频道","Addon channel"), function()
    return string.format(L("发 %d · 收到自己的 %d，最慢 %s 秒 · 收到别人的 %d","sent %d · own ones back %d, slowest %s s · from others %d"),
        counts.sent, counts.back, counts.back > 0 and string.format("%.1f", counts.slowest) or "—", counts.others),
        counts.sent > 0 and counts.back == 0 and "gold" or nil
end)
