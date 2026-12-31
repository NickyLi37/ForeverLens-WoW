-- Snapshots and identities are session-local. Next to the UI preferences,
-- SavedVariables only hold which boss fight was a kill or a wipe: no player.
local _, F = ...
if not F.active then return end
local T = F.T
F.history, F.cache, F.kept, F.known, F.results, F.seen = {}, {}, {}, {}, {}, {}
F.tab = "Overview"
local demoReturn
-- Boss fights that were read stay for this login. The client drops them: it
-- keeps 30 segments, trash included, and clears all of them in a new instance.
local shelf, shelved, room = {}, 0, 40
local function live(item) return type(item.id) == "number" end
-- How many boss pulls ended while their segment was not listed yet. Segments
-- come in the order of the pulls, so the next new ones are theirs.
local waiting = 0
-- The segments and lengths from when the interface was loaded. In the middle of
-- a fight only the running segment still grows.
local listed = {}
-- The meter is a mixed list of up to 30 segments. Keep its IDs for matching
-- late results, but never read player rows merely because a segment exists.
-- A segment first seen after login keeps its original scope across zone changes.
local origins = {}
function F.markSegments()
    listed = {}
    for _, item in ipairs(F.segments() or {}) do listed[item.id] = item.duration end
end
local function shelve(ids)
    local gone = {}
    for sid in pairs(F.cache) do
        if type(sid) == "number" and not ids[sid] then gone[#gone+1] = sid end
    end
    table.sort(gone)
    for _, sid in ipairs(gone) do
        local snap = F.cache[sid]
        snap.expired, F.cache[sid] = true, nil
        -- Without a single row there is nothing to open, and no refresh can bring it back.
        if F.hasMeterRows(snap) and (snap.result or snap.boss) then
            shelved = shelved+1
            local id = "kept" .. shelved
            snap.personal = snap.personal or F.personalMana.forReport(snap)
            snap.id, snap.dirty = id, nil
            F.cache[id], F.seen[id] = snap, F.seen[sid]
            table.insert(shelf, 1, {id=id, from=sid, name=snap.name, result=snap.result, inferred=snap.inferred, encounter=snap.encounter, pull=snap.pull,
                size=snap.size, duration=snap.duration, boss=true, map=snap.map, kind=snap.kind})
            if F.selected == sid then F.selected = id end
            if demoReturn and demoReturn.id == sid then demoReturn.id = id end
            local last = shelf[room+1]
            if last then shelf[room+1], F.cache[last.id], F.seen[last.id] = nil, nil, nil end
        end
    end
end
-- The client's list can be empty or short for a moment. A fight that is back in
-- it, to the same fraction of a second, takes its own place again.
local function unshelve(available)
    for _, item in ipairs(available) do
        for n, kept in ipairs(shelf) do
            local snap = F.cache[kept.id]
            if snap and kept.from == item.id and kept.name == item.name and kept.duration == item.duration then
                table.remove(shelf, n)
                snap.id, snap.expired = item.id, nil
                F.cache[item.id], F.kept[item.id], F.seen[item.id] = snap, snap, F.seen[kept.id]
                F.known[item.id] = true
                F.cache[kept.id], F.seen[kept.id] = nil, nil
                if F.selected == kept.id then F.selected = item.id end
                if demoReturn and demoReturn.id == kept.id then demoReturn.id = item.id end
                break
            end
        end
    end
end
-- The outcome belongs to a segment number. A reload forgets it, so it is also
-- saved with the segment's name and length: numbers start again some day.
local function save(item, p)
    -- The end of this pull was seen, so its time is known.
    F.seen[item.id] = p.at or F.seen[item.id]
    local record = {id=item.id, name=item.name, length=item.duration, result=p.result, inferred=p.inferred,
        encounter=p.encounter, size=p.size, at=F.seen[item.id], when=F.number(F.call(time)), pull=p.pull,
        map=p.map, kind=p.kind}
    local list = F.db.fights
    for i = #list, 1, -1 do
        if list[i].id == item.id then table.remove(list, i) end
    end
    list[#list+1] = record
    while #list > room do table.remove(list, 1) end
    return record
end
local function settle(item, p)
    local record = save(item, p)
    F.results[item.id] = record
    -- One-way reference only. SavedVariables never retain personal history.
    p.record = record
    if p.personal then p.personal.record = record end
end
local function recall(item)
    for _, record in ipairs(F.db.fights) do
        if record.id == item.id and record.name == item.name and record.length and item.duration
            and math.abs(record.length-item.duration) <= 1 then
            F.results[item.id] = record
            -- The time of day of another evening would read as tonight's.
            local now = F.number(F.call(time))
            if not (now and record.when) or now-record.when < 43200 then F.seen[item.id] = record.at or F.seen[item.id] end
            return record
        end
    end
end
-- The meter keeps its segments through a logout, but only for the character played last.
-- After another one the numbers start again, and a saved result would find a different fight.
-- The first list with anything in it tells which. An empty one may only be late.
local function keepListed(available)
    if not F.fresh or #available == 0 then return end
    F.fresh = nil
    local saved = {}
    for i = #available, 1, -1 do saved[#saved+1] = F.results[available[i].id] or recall(available[i]) end
    F.db.fights = saved
end
function F.resetSessions()
    shelve({})
    local cache, seen, index = {}, {}, nil
    F.history = {}
    for i, item in ipairs(shelf) do
        -- The client counts from the start again. An old number means nothing now.
        item.from = nil
        F.history[i], cache[item.id], seen[item.id] = item, F.cache[item.id], F.seen[item.id]
        if item.id == F.selected and not F.demo then index = i end
    end
    demoReturn = nil
    F.cache, F.seen, F.kept, F.known, F.results = cache, seen, {}, {}, {}
    local p = F.pending
    F.pending, F.demo, F.hint, F.unlinked, F.fight, F.doubt = nil, nil, nil, nil, nil, nil
    waiting, listed, origins = 0, {}, {}
    -- A pull that just ended loses its numbers. Its result is still to be told.
    if p and not p.announced then F.pending, p.before, p.segment = p, nil, nil end
    -- The numbers start again. A saved result whose segment is gone would find a different
    -- fight, and whatever the client adds from here on is new. During a login nothing is known yet.
    local list = (F.baseline or F.inCombat) and F.segments()
    if list then
        local saved = {}
        for i = #list, 1, -1 do saved[#saved+1], F.known[list[i].id] = recall(list[i]), true end
        F.baseline, F.db.fights = true, saved
    end
    F.index = index
    if not index then F.selected, F.current = nil, nil end
    -- After a reset during a pull the meter only has the rest of that pull.
    local now = F.encounter
    if now then
        now.before, now.late, now.emptied = {}, 0, GetTime()
        -- The rest of the pull may be listed by the time this event arrives. It still grows.
        for i, item in ipairs(list or {}) do now.before[item.id] = i > 1 or item.duration end
    end
end
-- As long as this pull, as far as the meter can tell.
local function fits(item, p)
    local length = p.length or p.duration
    return item.duration and length and math.abs(item.duration-length) <= math.max(8, length*.10) or false
end
-- Whether a segment is from before this pull. One that has grown since was still running.
local function older(item, p)
    local was = p.before and p.before[item.id]
    return was and not (type(was) == "number" and item.duration and item.duration > was+1) or false
end
-- The newest boss segment is the fight that just ended. Its number keeps the
-- result even when the next pull starts at once or the interface was reloaded.
local function claim(p, also)
    -- The segment of an earlier pull is still to come. The newest one may be that.
    if p.late > 0 then return end
    local token = F.nameKey(also or p.name)
    local boss = F.named[token]
    for _, item in ipairs(F.segments() or {}) do
        local name = F.segmentKey(item.name)
        local known = F.named[name]
        local same = name == token or boss and known == boss or false
        if not older(item, p) and (item.boss or same) then
            -- After a reload in combat the name, a saved result and a length that no longer
            -- grows tell the pull before from this one.
            local over = not p.before and (not same or recall(item)
                or (item.duration or 0) > 0 and listed[item.id] == item.duration)
            local taken = F.results[item.id]
            if taken and taken.pull ~= p.pull or over or not (same or not known) or p.wary and not fits(item, p) then return end
            settle(item, p)
            return item.id
        end
    end
end
-- A world boss, a scenario and PvP can all send encounter events too. If the
-- zone APIs are still settling, only an encounter in the PvE catalogue suffices.
local ignored
local function scope(id)
    local inside, kind, map = F.zone()
    if inside then return kind, map end
    local boss = inside == nil and F.encounters[id]
    if boss then return boss.zone.raid and "raid" or "party", tonumber(boss.zone.key:match("^%d+")) end
end
-- F.encounter is the boss fight that goes on. Two can be pulled at once: the newer one then has the
-- older one "under" it, and each end finds the start with its own number.
local function take(id)
    local e, upper = F.encounter, nil
    while e and e.encounter ~= id do upper, e = e, e.under end
    if not e then return end
    if upper then upper.under = e.under else F.encounter = e.under end
    e.under = nil
    return e
end
-- The last pull that was put down without an end. The end may still come.
local closed
-- A new fight ends the guesses about the one before it, which may still be read. If the new one turns
-- out to be a pull by mistake, they are taken up again. Combat and the pull of a boss begin within
-- seconds of each other, in either order.
local aside
function F.setAside()
    if F.encounter or aside and GetTime()-aside.at < 5 then return end
    local u = F.unlinked or {}
    aside = {at=GetTime(), pending=F.pending, unlinked=F.unlinked, retry=u.retry, candidate=u.candidate, preview=u.preview}
end
local function resume()
    local old = aside
    aside = nil
    if not old or F.pending or F.unlinked then return end
    F.pending, F.unlinked = old.pending, old.unlinked
    if old.pending then old.pending.ready = nil end
    if old.unlinked then old.unlinked.retry, old.unlinked.candidate, old.unlinked.preview = old.retry, old.candidate, old.preview end
    if old.preview then old.preview.expired = nil end
end
-- These two are summoned, and the client never tells of their end: neither ENCOUNTER_END nor
-- BOSS_KILL comes. The desktop has the same rule for a log without the end mark (src/parser.ts).
local silent = {[3760]=true, [3761]=true}
function F.startEncounter(id, name, _, size)
    id = F.number(id)
    local kind, map = scope(id)
    ignored = not kind and id or nil
    if not kind then return end
    -- The end of the one before never came: everybody had left combat since, or it is the same boss.
    local open = F.encounter
    if closed and closed.encounter == id then closed = nil end
    if open and (open.rested or open.encounter == id) then F.closeEncounter(open.rested or GetTime()) end
    local before, late = nil, waiting
    if F.baseline then
        before = {}
        for sid in pairs(F.known) do before[sid] = true end
        -- The last pull may have ended a moment ago, with no refresh since. Only the
        -- newest segment can be the running one, and if it is longer than this combat only its
        -- growth will tell: others may have fought before this player joined in, and a refresh
        -- may have seen it by then.
        local since = F.inCombat and GetTime()-F.inCombat or 0
        for i, item in ipairs(F.segments() or {}) do
            local known = before[item.id]
            if known or i > 1 or (item.duration or 0) > since+2 then
                before[item.id] = i == 1 and item.duration or true
                if not known and item.boss and not F.results[item.id] then late = late-1 end
            end
        end
    end
    F.setAside()
    F.encounter = {
        encounter = id, name = F.text(name) or T("首领", "Boss"),
        size = F.number(size), started = GetTime(), before = before, late = math.max(0, late), kind=kind, map=map,
        dark = F.meterOn() == false or nil, stood = F.living(),
        silent = silent[id], fought = F.inCombat and true or nil, wary = F.doubt and not F.doubt.segment or nil, under = F.encounter,
    }
    F.pending, F.unlinked, F.doubt = nil, nil, nil
    if not F.encounter.under then F.personalMana.begin(F.encounter) end
end
-- The client reports an empty reset as a pull that began and ended at once, at most a few slow frames
-- apart. The shortest real pull we know of lasted .8 seconds.
F.instant = .25
-- What is known of a pull once it is over. "e" is its start, unless nobody saw that.
local function over(e, id, name, size, result, at)
    return {
        encounter = id, name = name or e and e.name or T("首领", "Boss"), result = result, size = size or e and e.size,
        duration = e and math.max(0, at-e.started) or nil, length = e and e.emptied and at-e.emptied or nil,
        before = e and e.before or nil, late = e and e.late or 0, wary = e and e.wary,
        finished = at, at = F.text(F.call(date, "%H:%M")), kind = e and e.kind, map = e and e.map,
        real = e and F.fallen(e.stood) or nil,
        -- The client's meter was off when it began or when it ended.
        dark = e and e.dark or F.meterOn() == false or nil,
    }
end
-- One line in the chat for a fight that is over, once. Bosses that were pulled at once are all told.
local function tell(p, length)
    for _, q in ipairs(p.beside or {}) do tell(q) end
    if not p.announced and p.result and F.db.notify then
        F.say(p.name .. " · " .. F.outcome(p) .. " " .. F.time(p.duration or length))
    end
    p.announced = true
end
-- A pull and the ones of other bosses that ended while it was fought.
local function group(p)
    local list = {p}
    for _, q in ipairs(p.beside or {}) do list[#list+1] = q end
    return list
end
-- Bosses that are fought at once hit people in the same seconds. One that was no pull by mistake makes
-- attempts of them all, as on the desktop.
local function count(list)
    for _, q in ipairs(list) do
        if F.pulls.brief(q) then
            q.real = true
            F.pulls.finish(q.pull, q)
        end
    end
end
local finish
-- What ended beside a boss of which nobody will hear any more is told without him.
local function release(e)
    local last = e.beside and table.remove(e.beside)
    if last then finish(last, e) end
end
-- Finds the segment of a pull that is over, and hands it on to be read and told.
function finish(p, e)
    local other, ended = F.encounter, e and e.beside or {}
    -- Beside another boss an empty, instant reset is no pull either. What ended before it is.
    if e and p.result == "wipe" and p.duration <= F.instant and (other or ended[1]) then
        F.pulls.drop(p.pull)
        release(e)
        return
    end
    if other then
        -- The other boss still fights. A segment they share is his, and his end tells of all. Until
        -- then one of its own is only saved, for the player may load the interface again.
        other.beside = other.beside or {}
        for _, q in ipairs(ended) do table.insert(other.beside, q) end
        table.insert(other.beside, p)
        local own = F.correlate(p, F.segments() or {})
        if own then save(own, p) end
        return
    end
    p.beside = ended[1] and ended or nil
    p.segment = claim(p)
    for _, q in ipairs(ended) do
        local list = F.segments() or {}
        local mine = not p.segment and F.correlate(p, list)
        if mine then settle(mine, p); p.segment = mine.id end
        local theirs = F.correlate(q, list)
        if theirs then settle(theirs, q) end
        p.segment = p.segment or claim(p, q.name)
    end
    local all, real = group(p), nil
    for _, q in ipairs(all) do real = real or not F.pulls.brief(q) end
    if real then count(all) end
    p.doubt = not real or nil
    if e then F.personalMana.follow(p) end
    -- An empty, instant reset has no segment to wait for. Counting it
    -- would incorrectly reserve the next real segment for this reset.
    if F.personalMana.finish(e and p) == false or not F.personalMana.available() and e and p.result == "wipe"
        and p.duration <= F.instant and not p.segment then
        F.pulls.drop(p.pull)
        resume()
        return
    end
    if p.doubt then F.doubt = p; resume(); return end
    -- Whoever goes on to the next boss without leaving combat has not been told of the one before.
    if aside and aside.pending then tell(aside.pending) end
    aside, F.pending = nil, p
    if not p.segment then waiting = waiting+1 end
end
-- The player has left, and nobody tells him how the fight ends.
function F.dropEncounter()
    F.personalMana.cancel()
    if not F.encounter then return end
    while F.encounter do release(take(F.encounter.encounter)) end
    resume()
end
function F.endEncounter(id, name, _, size, success)
    id, success = F.number(id), F.number(success)
    local skip = ignored and id == ignored
    ignored = nil
    if skip or not id or (success ~= 0 and success ~= 1) then F.dropEncounter(); return end
    local e = take(id)
    local again = not e and closed and closed.encounter == id and closed or nil
    e = e or again
    local p = over(e, id, F.text(name), F.number(size), success == 1 and "kill" or "wipe", GetTime())
    if not e then p.kind, p.map = scope(id) end
    if not p.kind then F.personalMana.cancel(); return end
    if again then
        closed, p.announced = nil, again.told == p.result
        p.pull = F.pulls.finish(again.pull, p) and again.pull
    end
    p.pull = p.pull or F.pulls.add(p).n
    finish(p, e)
end
-- Everybody is out of combat and no end was reported, at least not yet. About most bosses nobody
-- guesses: the pull stays on record without a result, and an end that comes after all adds it. A boss
-- that never reports one was killed when most of the group still stood at that moment ("standing").
function F.closeEncounter(at, standing)
    while F.encounter do
        local e = take(F.encounter.encounter)
        local kill = standing and e.silent
        if not kill then F.personalMana.cancel() end
        if at-e.started > F.instant then
            local p = over(e, e.encounter, nil, nil, kill and "kill" or nil, at)
            p.inferred = kill or nil
            p.pull = F.pulls.add(p).n
            e.pull, e.told, closed = p.pull, p.result, e
            finish(p, e)
        else release(e) end
    end
end
-- The group has just left combat. For a boss that never reports its end this is the moment that
-- tells: later on, whoever ran back after a wipe stands there alive as well. A pull of a few seconds
-- waits, for the fight may only be about to begin.
function F.judge(at, alive, total)
    local e = F.encounter
    if not e or not e.silent or F.pulls.brief({duration=at-e.started}) then return end
    F.closeEncounter(at, alive*2 > total)
    return true
end
local function claimed(p, available)
    for _, item in ipairs(p.segment and available or {}) do
        if item.id == p.segment then return item end
    end
end
-- A stale session for the same boss is never evidence about the next pull.
-- Do not link unnamed pulls on duration alone, or guess between two matches.
function F.correlate(p, available)
    if not p or not p.before or not p.duration or p.duration < 1 then return end
    local found
    local token = F.nameKey(p.name)
    if #token < 2 then return end
    local boss = F.named[token]
    if boss and F.encounters[p.encounter] and F.encounters[p.encounter]~=boss then return end
    -- Earlier pulls wait as well. The first new segments are theirs.
    local others = p.late or 0
    for i = #available, 1, -1 do
        local item = available[i]
        -- The meter appends a pull number. A boss name occurring inside a
        -- different name is not evidence, even if both pulls took as long.
        local name = F.segmentKey(item.name)
        -- Two boss fights cannot overlap. A new fight with the client's mark
        -- is this pull, even under a name the catalogue does not list.
        local matches = name==token or (boss and F.named[name]==boss) or (item.boss and item.duration and not F.named[name])
        if not matches and boss and not F.named[name] and token:find("·",1,true) then
            matches = name:gsub("・",""):gsub("·","")==token:gsub("·","")
        end
        local timed = item.duration and item.duration>0
        local new = not older(item, p) and not F.results[item.id]
        if new and others > 0 and (matches or item.boss) then others = others-1
        elseif new and matches and (not timed or fits(item, p)) then
            if found then return end
            found = item
        end
    end
    return found
end

-- A client's segment label need not be the encounter name. Offer a direct
-- preview for one fresh, close-duration segment. Never attach a result or
-- replace a known boss using elapsed time alone.
local function preview(p, list)
    if not p.before or not p.duration or p.duration<5 then return end
    local found
    for _,s in ipairs(list) do
        local boss = F.bossFor(s)
        if live(s) and not older(s, p) and not s.result and not F.results[s.id] and s.duration and s.duration>0
            and (not boss or boss.encounter==p.encounter)
            and math.abs(s.duration-(p.length or p.duration))<=math.max(3,p.duration*.03) then
            if found then return end
            found=s
        end
    end
    return found
end
function F.previewNote(s)
    return string.format(T("有一段 %s 的统计，可能是这一场。","A segment of %s may be this fight."), F.time(s.duration))
end
function F.openSegment()
    local s=F.current
    if F.locked() or F.demo or F.hint or not s or s~=F.unlinked then return end
    if s.preview and s.preview.currentType and not s.preview.expired then
        F.current, F.tab = s.preview, "Overview"
        F.resetPages()
        F.draw()
        return
    end
    if not s.candidate then return end
    for i,item in ipairs(F.history) do
        if item.id==s.candidate.id and F.known[item.id] then
            if s.preview and s.preview.id==item.id then F.cache[item.id]=s.preview end
            F.select(i,"Overview")
            return
        end
    end
end

local readAt = 0
local function read(item)
    readAt = GetTime()
    return F.snapshot(item)
end
local function selectSession(index, tab, bookmark, defer)
    local item = F.history[index]
    if not item then return end
    local snap = item.id and F.cache[item.id] or nil
    if snap and snap.dirty and not F.locked() then snap = nil end
    if defer and item.id and not snap then
        item.dirty = true
    elseif not snap and item.id then
        if F.locked() then return end
        snap = read(item)
        if snap then F.cache[item.id] = snap end
    end
    demoReturn=nil
    F.index, F.selected, F.demo, F.current = index, item.id, nil, snap or item
    if tab then F.tab = tab end
    if F.resetPages then F.resetPages(bookmark) end
    return true
end
function F.select(index, tab, bookmark)
    if not selectSession(index,tab,bookmark) then return end
    -- A player chose a native segment. A remaining fast poll must not
    -- bounce them back to the unresolved result.
    if F.selected and F.unlinked and F.pending==F.unlinked.retry then F.pending=nil end
    F.held = nil
    if F.draw then F.draw() end
end
-- Opening the report from a guide, history, or the minimap must see the
-- latest meter data. Other pages only need the lightweight session list.
function F.loadReport()
    local s = F.current
    if not s or not s.dirty or F.demo or F.hint or F.locked() then return end
    local item = F.history[F.index]
    if not item or not item.id or item.id~=s.id or not F.known[item.id] then return end
    local snap = read(item)
    if snap then F.current, F.cache[item.id] = snap, snap end
end
-- The shelf keeps what was read, and after a reload or a login nothing was. The boss fights in the
-- list are read one by one, a second apart, before newer segments push them out.
local reading = false
function F.readListed()
    if reading then return end
    local tried = {}
    local function step()
        reading = false
        if F.locked() or F.hint then return end
        local item, newer
        for _, other in ipairs(F.history) do
            if live(other) then
                -- Without a result the newest segment may still be going on.
                if (other.result or other.boss and newer) and not F.cache[other.id] and not tried[other.id] then item = other end
                newer = true
            end
        end
        if not item then return end
        tried[item.id] = true
        local snap = F.snapshot(item)
        if F.hasMeterRows(snap) then F.cache[item.id] = snap end
        -- The page of the evening says what each attempt came to. It learns that here.
        if F.ui.view == "evening" then F.draw() end
        reading = true
        C_Timer.After(1, step)
    end
    reading = true
    C_Timer.After(1, step)
end
function F.showDemo()
    if not F.demo then
        local view = F.ui.root and F.ui.root:IsShown() and F.ui.view or "home"
        if view == "intro" then view = "home" end
        demoReturn={id=F.current and F.current.id,tab=F.tab,focus=F.ui.focus,detail=F.ui.offsetR,view=view}
    end
    F.demo, F.index, F.selected, F.current, F.tab = true, nil, nil, F.sample(), "Overview"
    F.resetPages()
    F.open("Overview")
end
function F.leaveDemo(view)
    if not F.demo then return end
    local bookmark=demoReturn
    demoReturn=nil
    F.demo, F.current, F.selected, F.index = nil, nil, nil, nil
    F.tab = "Overview"
    F.resetPages()
    view = view or bookmark and bookmark.view or "home"
    F.ui.view = view
    local defer = view ~= "report" and view ~= "mana" or F.locked()
    if bookmark and bookmark.id then
        for i,item in ipairs(F.history) do
            if item.id==bookmark.id then
                selectSession(i,bookmark.tab,bookmark,defer)
                if F.current then F.draw(); return end
                break
            end
        end
    end
    selectSession(1, nil, nil, defer)
    F.draw()
end
-- Whether a fight began after this player's last one, so that he had no part in it.
local function others(item)
    return F.fought and not F.inCombat and item.duration and GetTime()-item.duration > F.fought+1.5
end
-- What the open page shows of the list. How long the others' fight has become is no news,
-- except for a page or a menu that lists the fights.
local function listing()
    local menu, page = F.menus[F.ui.menu], F.pages[F.ui.view]
    local full = menu and menu.lists or page and page.lists
    local parts = {tostring(F.index), tostring(F.hint), tostring(F.unlinked)}
    for _, item in ipairs(F.history) do
        parts[#parts+1] = tostring(item.id) .. tostring(item.result)
        if full then parts[#parts+1] = tostring(item.name) .. F.time(item.duration) .. tostring(item.unreadable) end
    end
    return table.concat(parts, " ")
end
-- A linked encounter is authoritative, even when the meter used a generic
-- title. With no result, use a unique catalogue name, or the client's boss
-- marker on a segment observed inside a dungeon or raid. Never infer a zone
-- for an unidentified segment that was already present at login.
local function include(item, result)
    if result then
        local kind = F.instanceKind(result)
        if not kind and result.pull then
            local r = F.pulls.find(result.pull)
            if r and r.encounter == result.encounter then
                kind, result.map = F.instanceKind(r), r.map
            end
        end
        if not kind then return false end
        -- A pull by mistake is no fight to look at.
        local pull = result.pull and F.pulls.find(result.pull)
        if pull and pull.reset then return false end
        item.encounter, item.result, item.size, item.pull = result.encounter, result.result, result.size, result.pull
        item.inferred = result.inferred
        item.map, item.kind = result.map, kind
        result.length = item.duration or result.length
    else
        local origin = origins[item.id]
        if origin == false then return false end
        local boss = F.bossFor(item)
        if not boss and not (item.boss and origin and not F.unnamed(item.name)) then return false end
        item.encounter = boss and boss.encounter
        item.kind = boss and (boss.zone.raid and "raid" or "party") or origin.kind
        item.map = origin and origin.map or nil
    end
    -- A unique name is enough to browse. Only a marked encounter or
    -- linked result warrants background detail reads and a retained copy.
    item.boss = item.boss or result and true
    return true
end

-- A pull of a few seconds is most likely none, so nothing is said about it at first. As soon as its
-- numbers show that somebody fell or was hurt, it is told like any other.
local function weigh(available)
    local p = F.doubt
    if not p then return end
    p.ready = p.ready or GetTime()
    local all, real = group(p), nil
    for _, q in ipairs(all) do
        local item = claimed(q, available) or F.correlate(q, available)
        if item then
            settle(item, q)
            q.segment = item.id
            F.snapshot({id=item.id, name=item.name, boss=true, duration=item.duration, result=q.result, encounter=q.encounter,
                size=q.size, pull=q.pull, kind=q.kind, map=q.map})
            local record = F.pulls.find(q.pull)
            real = real or record and not record.reset
        end
    end
    if real then
        count(all)
        if F.pending then tell(F.pending) end
        p.doubt, p.ready = nil, nil
        F.pending, F.unlinked, F.doubt = p, nil, nil
    elseif GetTime()-p.ready >= 5 then F.doubt, p.doubt, p.reset = nil, nil, true end
end
-- "event" is a refresh that the meter asked for. It asks with every blow of others who fight on, so
-- a fight that is over is read for it every third second. Returns true when that is still to come.
function F.refresh(force, fromTimer, event)
    if F.locked() then return end
    local shown, mana, before = F.current, F.personalMana.latest, event and listing()
    local rest, later = event and GetTime()-readAt < 3, nil
    local available, reason = F.available()
    weigh(available or {})
    F.personalMana.settle()
    local p, match = F.pending, nil
    if p then p.ready = p.ready or GetTime() end
    F.hint = reason
    if available then
        -- Keep a late result eligible for a bounded retry even after the
        -- fast poll ended. Do not pull users out of an older report.
        local late=F.unlinked and F.unlinked.retry
        local viewing=F.unlinked and F.current and F.current.currentType and F.current==F.unlinked.preview
        if not p and late and (F.current==F.unlinked or viewing) and not F.demo and late.before
            and GetTime()-late.ready<=60 and (F.correlate(late,available) or preview(late,available)
                or (#available==0 and force)) then
            p=late
        end
        unshelve(available)
        keepListed(available)
        local ids = {}
        local inside, kind, map = F.zone()
        -- The meter has no wall clock. A segment that appears while we are
        -- watching gets the time it was first seen; older ones stay undated.
        local clock = F.baseline and F.text(F.call(date, "%H:%M"))
        for _, item in ipairs(available) do
            ids[item.id] = true
            if F.baseline and not F.known[item.id] and not listed[item.id] and inside ~= nil then
                origins[item.id] = inside and {kind=kind, map=map} or false
            end
        end
        shelve(ids)
        for sid in pairs(origins) do if not ids[sid] then origins[sid] = nil end end
        for sid in pairs(F.seen) do if type(sid)=="number" and not ids[sid] then F.seen[sid] = nil end end
        for sid in pairs(F.kept) do if not ids[sid] then F.kept[sid] = nil end end
        for sid in pairs(F.results) do if not ids[sid] then F.results[sid] = nil end end
        if p then
            match = claimed(p, available) or F.correlate(p, available)
            if match then
                -- We only saw the group leave combat. The meter may know the end better.
                if p.inferred and match.duration and match.duration < p.duration then p.duration = match.duration end
                settle(match, p)
                F.cache[match.id] = nil
                F.pending = nil
                F.fight = {id = match.id, at = GetTime()}
            elseif GetTime() - p.ready >= 5 then
                F.pending = nil
            end
        end
        local latest = F.history[1] and F.history[1].id
        local nextList = {}
        for _, item in ipairs(available) do
            local result = F.results[item.id] or recall(item)
            if #nextList < 30 and include(item, result) then
                if clock and not F.known[item.id] and not F.seen[item.id] then F.seen[item.id] = clock end
                nextList[#nextList+1] = item
            end
        end
        F.known, F.baseline = ids, true
        for _, item in ipairs(shelf) do nextList[#nextList+1] = item end
        F.history = nextList
        -- Read a finished boss fight in full although nothing shows it yet, and
        -- again while late rows arrive, after the next fight if that began at once.
        -- Whoever leaves the group loses the name.
        local fight, fresh = F.fight, nil
        local again = fight and (match or force) and (not fight.again or GetTime()-fight.at<=12)
        later = again and rest and not match
        if again and not later then
            for _, item in ipairs(nextList) do
                if item.id==fight.id then
                    fresh, fight.again = read(item), not match
                    if fresh then F.cache[item.id] = fresh end
                end
            end
        end
        if match then
            F.unlinked = nil
        elseif p then
            F.unlinked = {name=p.name, result=p.result, inferred=p.inferred, duration=p.duration, encounter=p.encounter,
                size=p.size, pull=p.pull, kind=p.kind, map=p.map, dark=p.dark, retry=p, candidate=preview(p,nextList)}
        elseif F.unlinked and F.history[1] and not F.unlinked.beforeID then
            F.unlinked.beforeID = F.history[1].id
        end
        if F.unlinked then
            if p then F.unlinked.beforeID = F.history[1] and F.history[1].id or -1 end
            if p or not F.history[1] or F.unlinked.beforeID == F.history[1].id then
                local s=F.unlinked
                local attempt=s.retry
                if s.candidate and not ids[s.candidate.id] then s.candidate,s.preview=nil,nil end
                if attempt and (p or force or not s.preview) and GetTime()-attempt.ready<=60
                    and (not fromTimer or F.watching() or F.glanceWanted(p)) then
                    -- A near-duration segment is separate from the result.
                    -- Let the card display its real rows under an unlinked
                    -- title instead of leaving the member list empty.
                    local snap=s.candidate and F.snapshot(s.candidate)
                    if F.hasMeterRows(snap) then s.preview=snap
                    elseif #available == 0 then s.preview=F.peekCurrent(attempt) end
                end
                table.insert(F.history, 1, F.unlinked)
            else
                F.unlinked = nil
            end
        end
        local target = 1
        -- A newer trash segment helps us tell that a boss fight is over. It
        -- must never change which report is selected or become a page itself.
        local top = available[1]
        local first = nextList[1]
        local hold = first and live(first) and F.selected and F.selected ~= first.id and others(first)
        local preserve = not p and F.index and (hold or F.index > 1 and not F.held) and F.selected
        F.held = hold and (F.held or F.index == 1) or nil
        for i, item in ipairs(F.history) do
            if (match and item.id == match.id) or (preserve and item.id == F.selected) then target = i; break end
        end
        if p or not F.demo then
            local item = F.history[target]
            if item then
                local changed = F.selected ~= item.id or not F.current or (p and not p.announced)
                    or (not item.id and F.current~=item)
                -- A freshly created segment can be incomplete for several seconds.
                local defer = fromTimer and not F.watching() and not F.glanceWanted(p)
                local known = fromTimer and not changed and not match and live(item) and top
                    and F.current.stats and not F.current.dirty
                -- A fight with a newer one behind it is over. Once its late rows are in, the others'
                -- next fight is no reason to read it again, with one recap for every death.
                local done = known and item.id ~= top.id and ((top.duration or 0) > 12 or not available[2] or available[2].id ~= item.id)
                if fresh and fresh.id==item.id then
                    if not changed then F.current = fresh end
                elseif done then
                    -- Nothing to do.
                elseif known and rest and not defer and item.duration == F.current.duration then
                    later = true
                elseif force and defer and not changed and not match and live(item) and F.current then
                    F.current.dirty = true
                elseif force and live(item) and (target == 1 or F.selected == item.id) then
                    F.cache[item.id] = nil
                    if not changed then
                        local snap = read(item)
                        if snap then F.current, F.cache[item.id] = snap, snap end
                    end
                end
                if viewing and item.preview and item.preview.currentType and not match then
                    F.current, F.index=item.preview,target
                elseif changed or match or (latest ~= item.id and not preserve) then
                    selectSession(target, p and "Overview" or nil, nil, defer)
                else
                    F.index = target
                end
            else
                F.current, F.selected, F.index = nil, nil, nil
            end
        end
    elseif p then
        demoReturn=nil
        F.unlinked = {name=p.name, result=p.result, inferred=p.inferred, duration=p.duration, encounter=p.encounter, size=p.size, pull=p.pull, kind=p.kind, map=p.map, dark=p.dark, retry=p}
        -- What was read before needs no meter. It stays in the list.
        local list = {F.unlinked}
        for _, item in ipairs(F.history) do
            if item.id and F.cache[item.id] then list[#list+1] = item end
        end
        F.history, F.selected, F.index, F.demo, F.current = list, nil, 1, nil, F.unlinked
        if GetTime()-p.ready>=5 then F.pending=nil end
    end
    waiting = F.pending and 1 or 0
    if p and not p.announced then
        -- Of bosses that were pulled at once the report is that of the last one.
        tell(p, match and match.duration)
        if p.result then F.glance(p) end
    end
    if F.draw and not (event and not p and F.current == shown and F.personalMana.latest == mana and listing() == before) then F.draw() end
    return later
end
